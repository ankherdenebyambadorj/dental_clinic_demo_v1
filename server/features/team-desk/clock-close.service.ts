import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { branches, staff, timeEntries, type OpeningHours } from '../../db/schema';
import { SYSTEM_ACTOR, writeAudit } from '../../lib/audit';
import { timeToMinutes, zonedParts, zonedToUtc } from '../../lib/time';

/**
 * When an open shift is closed automatically, and at what time.
 * Clocked in before the branch closes: closed at closing time, once that has passed.
 * Clocked in on a closed day or after closing: closed one second after clock-in (0 minutes) at the end of
 * that day, so the admin corrects it by hand. (The table requires clock-out after clock-in.)
 */
export function autoClosePlan(clockIn: Date, hours: OpeningHours): { due: Date; clockOut: Date } {
  const { date, weekday } = zonedParts(clockIn);
  const day = hours[weekday];
  const close = day ? zonedToUtc(date, timeToMinutes(day[1])) : null;
  if (close && close > clockIn) return { due: close, clockOut: close };
  return { due: zonedToUtc(date, 24 * 60), clockOut: new Date(clockIn.getTime() + 1000) };
}

/** Closes every shift left open past its deadline and flags it auto-closed. Safe to call on each request. */
export async function closeStaleShifts(db: Db, now: Date): Promise<void> {
  const open = await db
    .select({
      id: timeEntries.id,
      clockIn: timeEntries.clockIn,
      branchId: timeEntries.branchId,
      staffBranch: staff.branchId,
    })
    .from(timeEntries)
    .innerJoin(staff, eq(staff.id, timeEntries.staffId))
    .where(isNull(timeEntries.clockOut));
  if (open.length === 0) return;
  const ids = [...new Set(open.flatMap((e) => [e.branchId, e.staffBranch]).filter((id): id is string => !!id))];
  const rows = ids.length ? await db.select().from(branches).where(inArray(branches.id, ids)) : [];
  const hoursOf = new Map(rows.map((b) => [b.id, b.openingHours]));
  for (const e of open) {
    const plan = autoClosePlan(e.clockIn, hoursOf.get(e.branchId ?? e.staffBranch ?? '') ?? {});
    if (now < plan.due) continue;
    await db.transaction(async (tx) => {
      const [closed] = await tx
        .update(timeEntries)
        .set({ clockOut: plan.clockOut, autoClosed: true })
        .where(and(eq(timeEntries.id, e.id), isNull(timeEntries.clockOut)))
        .returning({ id: timeEntries.id });
      if (closed) await writeAudit(tx, SYSTEM_ACTOR, 'clock.auto_close', 'time_entry', e.id, {});
    });
  }
}
