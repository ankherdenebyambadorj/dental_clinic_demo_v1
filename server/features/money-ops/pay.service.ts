import { and, eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { payRuns, staff, type PayRow } from '../../db/schema';
import type { StaffRow } from '../auth/auth.types';
import { writeAudit } from '../../lib/audit';
import { badRequest, notFound } from '../../lib/errors';
import { revenueByDoctor } from '../reports/revenue.repository';
import { monthMinutes } from '../team-desk/clock.service';
import { monthIsOver, monthRange } from './month';

/** Commission on collected revenue plus pay for clocked hours, rounded to whole tugriks. */
export function payFor(input: { revenue: number; commissionPercent: number; minutes: number; hourlyRate: number }) {
  const commission = Math.round((Math.max(input.revenue, 0) * input.commissionPercent) / 100);
  const hourlyPay = Math.round((input.minutes * input.hourlyRate) / 60);
  return { commission, hourlyPay, total: commission + hourlyPay };
}

export async function setDoctorPay(
  db: Db,
  actor: StaffRow,
  id: string,
  input: { commissionPercent: number; hourlyRate: number },
) {
  const [row] = await db.select().from(staff).where(eq(staff.id, id));
  if (!row) throw notFound('Ажилтан олдсонгүй.');
  if (row.role !== 'doctor') throw badRequest('not_doctor', 'Шимтгэлийн хувийг зөвхөн эмчид тохируулна.');
  return db.transaction(async (tx) => {
    const [saved] = await tx.update(staff).set(input).where(eq(staff.id, id)).returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'staff.pay_set', 'staff', id, input);
    return { id: saved.id, commissionPercent: saved.commissionPercent, hourlyRate: saved.hourlyRate };
  });
}

/** Every active doctor's pay for a month: revenue of their visits and their clocked hours. */
export async function computePay(db: Db, month: string): Promise<PayRow[]> {
  const { start, end } = monthRange(month);
  const [doctors, revenue, minutes] = await Promise.all([
    db
      .select()
      .from(staff)
      .where(and(eq(staff.role, 'doctor'), eq(staff.active, true))),
    revenueByDoctor(db, start, end),
    monthMinutes(db, month),
  ]);
  return doctors
    .map((d) => {
      const r = revenue.find((x) => x.id === d.id)?.revenue ?? 0;
      const m = minutes.find((x) => x.staffId === d.id)?.minutes ?? 0;
      return {
        staffId: d.id,
        name: d.fullName,
        revenue: r,
        commissionPercent: d.commissionPercent,
        minutes: m,
        hourlyRate: d.hourlyRate,
        ...payFor({ revenue: r, commissionPercent: d.commissionPercent, minutes: m, hourlyRate: d.hourlyRate }),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Month end: saves the calculation. Refused while the month is still running. */
export async function createPayRun(db: Db, now: Date, actor: StaffRow, month: string) {
  if (!monthIsOver(month, now)) {
    throw badRequest('month_not_over', 'Сар дуусаагүй байна. Цалингийн тооцоог сар дууссаны дараа хийнэ үү.');
  }
  const rows = await computePay(db, month);
  return db.transaction(async (tx) => {
    const [run] = await tx.insert(payRuns).values({ month, rows, createdBy: actor.id, createdAt: now }).returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'pay_run.create', 'pay_run', run.id, {
      month,
      doctors: rows.length,
    });
    return run;
  });
}
