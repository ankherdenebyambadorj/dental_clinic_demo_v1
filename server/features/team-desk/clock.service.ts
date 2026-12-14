import { and, asc, eq, gte, isNull, lt } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { staff, timeEntries } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { conflict } from '../../lib/errors';
import { zonedParts, zonedToUtc } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';

const minutesBetween = (a: Date, b: Date) => Math.max(0, Math.round((b.getTime() - a.getTime()) / 60_000));

async function openEntry(db: Db, staffId: string) {
  const [row] = await db
    .select()
    .from(timeEntries)
    .where(and(eq(timeEntries.staffId, staffId), isNull(timeEntries.clockOut)));
  return row ?? null;
}

export async function clockState(db: Db, now: Date, actor: StaffRow) {
  const start = zonedToUtc(zonedParts(now).date, 0);
  const today = await db
    .select()
    .from(timeEntries)
    .where(and(eq(timeEntries.staffId, actor.id), gte(timeEntries.clockIn, start)));
  const todayMinutes = today.reduce((sum, e) => sum + minutesBetween(e.clockIn, e.clockOut ?? now), 0);
  const open = await openEntry(db, actor.id);
  return { open: open ? { clockIn: open.clockIn } : null, todayMinutes };
}

export async function clockIn(db: Db, now: Date, actor: StaffRow) {
  if (await openEntry(db, actor.id)) throw conflict('already_in', 'Та аль хэдийн "Ирсэн" дарсан байна.');
  await db.transaction(async (tx) => {
    const [row] = await tx.insert(timeEntries).values({ staffId: actor.id, clockIn: now }).returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'clock.in', 'time_entry', row.id, {});
  });
  return clockState(db, now, actor);
}

export async function clockOut(db: Db, now: Date, actor: StaffRow) {
  const open = await openEntry(db, actor.id);
  if (!open) throw conflict('not_in', 'Эхлээд "Ирсэн" дарна уу.');
  await db.transaction(async (tx) => {
    await tx.update(timeEntries).set({ clockOut: now }).where(eq(timeEntries.id, open.id));
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'clock.out', 'time_entry', open.id, {
      minutes: minutesBetween(open.clockIn, now),
    });
  });
  return clockState(db, now, actor);
}

/** Worked minutes per person in a clinic-local month ("YYYY-MM"). Open entries are not counted. */
export async function monthMinutes(db: Db, month: string) {
  const [y, m] = month.split('-').map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  const from = zonedToUtc(`${month}-01`, 0);
  const to = zonedToUtc(`${next}-01`, 0);
  const rows = await db
    .select({
      staffId: timeEntries.staffId,
      name: staff.fullName,
      role: staff.role,
      clockIn: timeEntries.clockIn,
      clockOut: timeEntries.clockOut,
    })
    .from(timeEntries)
    .innerJoin(staff, eq(staff.id, timeEntries.staffId))
    .where(and(gte(timeEntries.clockIn, from), lt(timeEntries.clockIn, to)))
    .orderBy(asc(staff.fullName));
  const byStaff = new Map<
    string,
    { staffId: string; name: string; role: string; minutes: number; days: Set<string> }
  >();
  for (const r of rows) {
    if (!r.clockOut) continue;
    const entry = byStaff.get(r.staffId) ?? {
      staffId: r.staffId,
      name: r.name,
      role: r.role,
      minutes: 0,
      days: new Set(),
    };
    entry.minutes += minutesBetween(r.clockIn, r.clockOut);
    entry.days.add(zonedParts(r.clockIn).date);
    byStaff.set(r.staffId, entry);
  }
  return [...byStaff.values()].map(({ days, ...rest }) => ({ ...rest, days: days.size }));
}
