import { and, asc, desc, eq, gte, isNull, lte } from 'drizzle-orm';
import type { Db, Executor } from '../../db/client';
import { bookingRuleChanges, settings } from '../../db/schema';
import { SYSTEM_ACTOR, writeAudit, type Actor } from '../../lib/audit';
import { badRequest, notFound } from '../../lib/errors';
import { zonedParts } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';
import { getSettings, type SettingsRow } from './settings.repository';

/** The five booking rules (24 h, 2 h, 2 moves, 3 no-shows in 90 days) as numbers. */
export interface BookingRules {
  freeHours: number;
  lockHours: number;
  maxMoves: number;
  noShowLimit: number;
  noShowWindowDays: number;
}

export const NOTICE_BEFORE_DAYS = 30;
export const NOTICE_AFTER_DAYS = 14;

const rulesOf = (r: BookingRules): BookingRules => ({
  freeHours: r.freeHours,
  lockHours: r.lockHours,
  maxMoves: r.maxMoves,
  noShowLimit: r.noShowLimit,
  noShowWindowDays: r.noShowWindowDays,
});
const shiftDate = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * Copies every change whose date has come into the settings row, oldest first. Claiming
 * the row (applied_at) first makes this safe when two requests arrive at once.
 */
export async function applyDueRuleChanges(db: Executor, now: Date): Promise<void> {
  const today = zonedParts(now).date;
  const due = await db
    .select()
    .from(bookingRuleChanges)
    .where(
      and(
        lte(bookingRuleChanges.effectiveFrom, today),
        isNull(bookingRuleChanges.appliedAt),
        isNull(bookingRuleChanges.cancelledAt),
      ),
    )
    .orderBy(asc(bookingRuleChanges.effectiveFrom), asc(bookingRuleChanges.createdAt));
  for (const change of due) {
    const [claimed] = await db
      .update(bookingRuleChanges)
      .set({ appliedAt: now })
      .where(and(eq(bookingRuleChanges.id, change.id), isNull(bookingRuleChanges.appliedAt)))
      .returning();
    if (!claimed) continue;
    await db
      .update(settings)
      .set({ ...rulesOf(change), updatedAt: now })
      .where(eq(settings.id, true));
    await writeAudit(db, SYSTEM_ACTOR, 'booking_rules.apply', 'booking_rule_change', change.id, {
      effectiveFrom: change.effectiveFrom,
    });
  }
}

/** Settings with every rule change that is due already applied. Use this wherever rules count. */
export async function getSettingsAt(db: Executor, now: Date): Promise<SettingsRow> {
  await applyDueRuleChanges(db, now);
  return getSettings(db);
}

/** A new set of rules from a date on. Today means at once. */
export async function scheduleRuleChange(
  db: Db,
  now: Date,
  actor: StaffRow,
  input: BookingRules & { effectiveFrom: string },
) {
  if (input.effectiveFrom < zonedParts(now).date) {
    throw badRequest('date_in_past', 'Хүчинтэй болох огноо өнөөдөр эсвэл ирээдүйд байна. Огноогоо засна уу.');
  }
  const actorRef: Actor = { kind: 'staff', id: actor.id };
  const change = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(bookingRuleChanges)
      .values({ ...rulesOf(input), effectiveFrom: input.effectiveFrom, createdBy: actor.id })
      .returning();
    await writeAudit(tx, actorRef, 'booking_rules.schedule', 'booking_rule_change', row.id, {
      effectiveFrom: row.effectiveFrom,
      ...rulesOf(row),
    });
    return row;
  });
  await applyDueRuleChanges(db, now);
  return change;
}

/** A change that has not started yet can be withdrawn. */
export async function cancelRuleChange(db: Db, now: Date, actor: StaffRow, id: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(bookingRuleChanges)
      .set({ cancelledAt: now })
      .where(
        and(
          eq(bookingRuleChanges.id, id),
          isNull(bookingRuleChanges.appliedAt),
          isNull(bookingRuleChanges.cancelledAt),
        ),
      )
      .returning();
    if (!row) throw notFound('Хүчинтэй болоогүй дүрмийн өөрчлөлт олдсонгүй.');
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'booking_rules.cancel', 'booking_rule_change', id);
    return row;
  });
}

/** The rules in force and the changes of the last 60 days and the future. */
export async function ruleOverview(db: Db, now: Date) {
  const current = await getSettingsAt(db, now);
  const changes = await db
    .select()
    .from(bookingRuleChanges)
    .where(gte(bookingRuleChanges.effectiveFrom, shiftDate(zonedParts(now).date, -60)))
    .orderBy(desc(bookingRuleChanges.effectiveFrom), desc(bookingRuleChanges.createdAt));
  return { current: rulesOf(current), changes };
}

/**
 * What the patient app announces: a change starting within 30 days ("upcoming") or one
 * that started in the last 14 days. Null when there is none.
 */
export async function ruleNotice(db: Executor, now: Date) {
  const today = zonedParts(now).date;
  const [change] = await db
    .select()
    .from(bookingRuleChanges)
    .where(
      and(
        isNull(bookingRuleChanges.cancelledAt),
        gte(bookingRuleChanges.effectiveFrom, shiftDate(today, -NOTICE_AFTER_DAYS)),
        lte(bookingRuleChanges.effectiveFrom, shiftDate(today, NOTICE_BEFORE_DAYS)),
      ),
    )
    .orderBy(desc(bookingRuleChanges.effectiveFrom), desc(bookingRuleChanges.createdAt))
    .limit(1);
  if (!change) return null;
  return { effectiveFrom: change.effectiveFrom, upcoming: change.effectiveFrom > today, rules: rulesOf(change) };
}
