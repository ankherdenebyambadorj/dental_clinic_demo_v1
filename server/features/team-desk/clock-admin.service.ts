import { and, asc, eq, gte, lt } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { staff, timeEntries } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { badRequest, notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';
import { closeStaleShifts } from './clock-close.service';
import { monthRange } from './clock.service';

/** «Ирцийн цаг»: every entry of a clinic-local month, for the admin to check and correct. */
export async function monthEntries(db: Db, now: Date, month: string) {
  await closeStaleShifts(db, now);
  const { from, to } = monthRange(month);
  return db
    .select({
      id: timeEntries.id,
      staffId: timeEntries.staffId,
      name: staff.fullName,
      clockIn: timeEntries.clockIn,
      clockOut: timeEntries.clockOut,
      inAccuracyM: timeEntries.inAccuracyM,
      outAccuracyM: timeEntries.outAccuracyM,
      autoClosed: timeEntries.autoClosed,
      correctedAt: timeEntries.correctedAt,
      correctionReason: timeEntries.correctionReason,
    })
    .from(timeEntries)
    .innerJoin(staff, eq(staff.id, timeEntries.staffId))
    .where(and(gte(timeEntries.clockIn, from), lt(timeEntries.clockIn, to)))
    .orderBy(asc(timeEntries.clockIn), asc(staff.fullName));
}

const MAX_SHIFT_MS = 24 * 60 * 60_000;

/** The admin sets an entry's times with a reason; the old and new times go to the audit log. */
export async function correctEntry(
  db: Db,
  now: Date,
  actor: StaffRow,
  id: string,
  input: { clockIn: Date; clockOut: Date; reason: string },
) {
  if (input.clockOut <= input.clockIn) throw badRequest('bad_times', 'Явсан цаг ирсэн цагаас хойш байна.');
  if (input.clockOut.getTime() - input.clockIn.getTime() > MAX_SHIFT_MS) {
    throw badRequest('bad_times', 'Нэг ээлж 24 цагаас урт байж болохгүй.');
  }
  if (input.clockOut > now) throw badRequest('bad_times', 'Ирээдүйн цаг оруулах боломжгүй.');
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(timeEntries).where(eq(timeEntries.id, id)).for('update');
    if (!before) throw notFound('Ирцийн бичлэг олдсонгүй. Хуудсаа шинэчлээд дахин оролдоно уу.');
    const [entry] = await tx
      .update(timeEntries)
      .set({ ...input, correctionReason: input.reason, correctedBy: actor.id, correctedAt: now })
      .where(eq(timeEntries.id, id))
      .returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'clock.correct', 'time_entry', id, {
      staffId: before.staffId,
      reason: input.reason,
      before: { clockIn: before.clockIn.toISOString(), clockOut: before.clockOut?.toISOString() ?? null },
      after: { clockIn: input.clockIn.toISOString(), clockOut: input.clockOut.toISOString() },
    });
    return entry;
  });
}
