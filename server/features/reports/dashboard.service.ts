import { and, desc, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import {
  appointments,
  invoices,
  materials,
  patientAccounts,
  patients,
  payments,
  refunds,
  services,
  staff,
} from '../../db/schema';
import { clinicDayRange, zonedParts, zonedToUtc } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';
import { listReminders } from '../reminders/reminders.service';

export type Period = 'today' | 'week' | 'month';

/** Clinic-local range: today, the last 7 days including today, or this calendar month. */
export function periodRange(now: Date, period: Period): { start: Date; end: Date } {
  const { start, end } = clinicDayRange(now);
  if (period === 'today') return { start, end };
  if (period === 'week') return { start: new Date(start.getTime() - 6 * 24 * 3_600_000), end };
  const { date } = zonedParts(now);
  return { start: zonedToUtc(`${date.slice(0, 7)}-01`, 0), end };
}

const int = (col: unknown) => sql<number>`coalesce(sum(${col}), 0)::int`;

/** The admin cards on Нүүр, computed from real records. */
export async function adminDashboard(db: Db, now: Date, period: Period) {
  const { start, end } = periodRange(now, period);
  const [paid] = await db
    .select({ n: int(payments.amount) })
    .from(payments)
    .where(and(gte(payments.createdAt, start), lt(payments.createdAt, end), isNull(payments.voidedAt)));
  const [refunded] = await db
    .select({ n: int(refunds.amount) })
    .from(refunds)
    .where(and(gte(refunds.createdAt, start), lt(refunds.createdAt, end)));
  const [invoiced] = await db
    .select({ n: int(invoices.total) })
    .from(invoices)
    .where(and(gte(invoices.createdAt, start), lt(invoices.createdAt, end), isNull(invoices.voidedAt)));
  const [unpaid] = await db
    .execute<{ n: number }>(
      sql`
    select coalesce(sum(greatest(i.total
      - coalesce((select sum(p.amount) from payments p where p.invoice_id = i.id and p.voided_at is null), 0)
      + coalesce((select sum(r.amount) from refunds r where r.invoice_id = i.id), 0), 0)), 0)::int as n
    from invoices i where i.voided_at is null`,
    )
    .then((r) => r.rows);
  const byStatus = await db
    .select({ status: appointments.status, noShow: appointments.noShow, count: sql<number>`count(*)::int` })
    .from(appointments)
    .where(and(gte(appointments.startsAt, start), lt(appointments.startsAt, end)))
    .groupBy(appointments.status, appointments.noShow);
  const count = (pred: (r: (typeof byStatus)[number]) => boolean) =>
    byStatus.filter(pred).reduce((sum, r) => sum + r.count, 0);
  const [newPatients] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(patients)
    .where(and(gte(patients.createdAt, start), lt(patients.createdAt, end)));
  const inRange = and(
    gte(appointments.startsAt, start),
    lt(appointments.startsAt, end),
    eq(appointments.status, 'done'),
  );
  const topServices = await db
    .select({
      name: services.name,
      count: sql<number>`count(*)::int`,
      revenue: sql<number>`coalesce(sum(${services.price}), 0)::int`,
    })
    .from(appointments)
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .where(inRange)
    .groupBy(services.name)
    .orderBy(desc(sql`count(*)`))
    .limit(5);
  const doctorLoad = await db
    .select({ id: staff.id, name: staff.fullName, count: sql<number>`count(*)::int` })
    .from(appointments)
    .innerJoin(staff, eq(staff.id, appointments.doctorId))
    .where(
      and(
        gte(appointments.startsAt, start),
        lt(appointments.startsAt, end),
        sql`${appointments.status} <> 'cancelled'`,
      ),
    )
    .groupBy(staff.id, staff.fullName)
    .orderBy(desc(sql`count(*)`));
  const stock = await db.select().from(materials).where(eq(materials.active, true)).orderBy(materials.name);
  return {
    period,
    from: start,
    to: end,
    revenue: paid.n - refunded.n,
    paid: paid.n,
    refunded: refunded.n,
    invoiced: invoiced.n,
    unpaid: unpaid?.n ?? 0,
    appointments: count(() => true),
    done: count((r) => r.status === 'done'),
    cancelled: count((r) => r.status === 'cancelled' && !r.noShow),
    noShow: count((r) => r.noShow),
    newPatients: newPatients.n,
    topServices,
    doctorLoad,
    lowStock: stock.filter((m) => m.qty <= m.minQty).map((m) => ({ ...m, lowStock: true })),
  };
}

/** Numbers on the side rail. Call reminders count only for reception. */
export async function badges(db: Db, now: Date, actor: StaffRow) {
  const { start, end } = clinicDayRange(now);
  const [requested] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(appointments)
    .where(
      and(
        eq(appointments.status, 'requested'),
        gte(appointments.startsAt, now),
        actor.role === 'doctor' ? eq(appointments.doctorId, actor.id) : undefined,
      ),
    );
  const [links] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(patientAccounts)
    .where(eq(patientAccounts.status, 'pending'));
  const [unpaid] = await db
    .execute<{ n: number }>(
      sql`
    select count(*)::int as n from invoices i where i.voided_at is null and i.total
      - coalesce((select sum(p.amount) from payments p where p.invoice_id = i.id and p.voided_at is null), 0)
      + coalesce((select sum(r.amount) from refunds r where r.invoice_id = i.id), 0) > 0`,
    )
    .then((r) => r.rows);
  const [today] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(appointments)
    .where(
      and(
        gte(appointments.startsAt, start),
        lt(appointments.startsAt, end),
        sql`${appointments.status} in ('requested', 'confirmed', 'arrived')`,
        actor.role === 'doctor' ? eq(appointments.doctorId, actor.id) : undefined,
      ),
    );
  const calls = actor.role === 'reception' ? await listReminders(db, now, undefined) : null;
  return {
    home: calls ? calls.calls.length + calls.inform.length : today.n,
    bookings: requested.n,
    patients: actor.role === 'doctor' ? 0 : links.n,
    payments: actor.role === 'doctor' ? 0 : (unpaid?.n ?? 0),
  };
}
