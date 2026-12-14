import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { cashClosings } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { badRequest, conflict } from '../../lib/errors';
import { zonedParts } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';
import { dayTotals } from '../payments/day-totals.service';

/** The day's closing, if any, and the cash the system expects in the drawer. */
export async function cashClosing(db: Db, date: string) {
  const [closing] = await db.select().from(cashClosings).where(eq(cashClosings.day, date));
  const totals = await dayTotals(db, date);
  return { date, expected: totals.cash, closing: closing ?? null };
}

/** Reception counts the drawer once per day. Any difference needs a reason. */
export async function closeCash(
  db: Db,
  now: Date,
  actor: StaffRow,
  input: { date: string; counted: number; reason: string },
) {
  if (input.date > zonedParts(now).date) {
    throw badRequest('future_day', 'Ирээгүй өдрийн хаалт хийх боломжгүй. Өнөөдөр эсвэл өмнөх өдрийг сонгоно уу.');
  }
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(cashClosings).where(eq(cashClosings.day, input.date));
    if (existing)
      throw conflict('already_closed', 'Энэ өдрийн хаалт хийгдсэн байна. Зөрүү гарвал админд мэдэгдэнэ үү.');
    const expected = (await dayTotals(db, input.date)).cash;
    const difference = input.counted - expected;
    const reason = input.reason.trim();
    if (difference !== 0 && reason.length < 3) {
      throw badRequest('reason_required', 'Тоолсон мөнгө системийн дүнгээс зөрж байна. Зөрүүний шалтгааныг бичнэ үү.');
    }
    const [row] = await tx
      .insert(cashClosings)
      .values({
        day: input.date,
        expected,
        counted: input.counted,
        difference,
        reason,
        closedBy: actor.id,
        createdAt: now,
      })
      .onConflictDoNothing()
      .returning();
    if (!row) throw conflict('already_closed', 'Энэ өдрийн хаалт хийгдсэн байна. Зөрүү гарвал админд мэдэгдэнэ үү.');
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'cash_closing.create', 'cash_closing', row.id, {
      date: input.date,
      expected,
      counted: input.counted,
      difference,
    });
    return row;
  });
}
