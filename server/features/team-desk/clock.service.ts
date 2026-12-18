import { and, asc, eq, gte, isNull, lt } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { branches, staff, timeEntries } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { conflict, forbidden } from '../../lib/errors';
import { zonedParts, zonedToUtc } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';
import { closeStaleShifts } from './clock-close.service';
import { branchAt, type ClockPoint, type Fix } from './geofence';

export const minutesBetween = (a: Date, b: Date) => Math.max(0, Math.round((b.getTime() - a.getTime()) / 60_000));

const OUTSIDE_MESSAGE = {
  in: 'Та эмнэлэг дээр байхгүй тул ирц бүртгэгдсэнгүй. Эмнэлэгт ирээд «Ирлээ» дахин дарна уу.',
  out: 'Та эмнэлэг дээр байхгүй тул явсан цаг бүртгэгдсэнгүй. Эмнэлэг дээрээс «Явлаа» дарна уу.',
} as const;

async function openEntry(db: Db, staffId: string) {
  const [row] = await db
    .select()
    .from(timeEntries)
    .where(and(eq(timeEntries.staffId, staffId), isNull(timeEntries.clockOut)));
  return row ?? null;
}

async function clockPoints(db: Db): Promise<ClockPoint[]> {
  const rows = await db.select().from(branches).where(eq(branches.active, true));
  return rows.flatMap((b) =>
    b.clockLatitude === null || b.clockLongitude === null
      ? []
      : [{ branchId: b.id, latitude: b.clockLatitude, longitude: b.clockLongitude, radiusM: b.clockRadiusM }],
  );
}

/**
 * Which branch the fix is at. Outside every branch the attempt is audited as "outside"
 * (no coordinates) and refused with a clear message.
 */
async function requireAtClinic(db: Db, actor: StaffRow, fix: Fix, kind: 'in' | 'out') {
  const points = await clockPoints(db);
  if (points.length === 0) {
    throw conflict(
      'no_clinic_location',
      'Эмнэлгийн байршил тохируулаагүй тул ирц бүртгэх боломжгүй. Админд хандаж салбарын байршлыг тохируулуулна уу.',
    );
  }
  const branchId = branchAt(fix, points);
  const accuracyM = Math.round(fix.accuracy);
  if (!branchId) {
    await writeAudit(db, { kind: 'staff', id: actor.id }, 'clock.refused', 'time_entry', null, {
      kind,
      inside: false,
      accuracyM,
    });
    throw forbidden('outside_clinic', OUTSIDE_MESSAGE[kind]);
  }
  return { branchId, accuracyM };
}

export async function clockState(db: Db, now: Date, actor: StaffRow) {
  await closeStaleShifts(db, now);
  const start = zonedToUtc(zonedParts(now).date, 0);
  const today = await db
    .select()
    .from(timeEntries)
    .where(and(eq(timeEntries.staffId, actor.id), gte(timeEntries.clockIn, start)));
  const todayMinutes = today.reduce((sum, e) => sum + minutesBetween(e.clockIn, e.clockOut ?? now), 0);
  const open = await openEntry(db, actor.id);
  return { open: open ? { clockIn: open.clockIn } : null, todayMinutes };
}

export async function clockIn(db: Db, now: Date, actor: StaffRow, fix: Fix) {
  await closeStaleShifts(db, now);
  if (await openEntry(db, actor.id)) throw conflict('already_in', 'Та аль хэдийн "Ирсэн" дарсан байна.');
  const at = await requireAtClinic(db, actor, fix, 'in');
  await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(timeEntries)
      .values({ staffId: actor.id, clockIn: now, branchId: at.branchId, inAccuracyM: at.accuracyM })
      .returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'clock.in', 'time_entry', row.id, {
      inside: true,
      accuracyM: at.accuracyM,
    });
  });
  return clockState(db, now, actor);
}

export async function clockOut(db: Db, now: Date, actor: StaffRow, fix: Fix) {
  await closeStaleShifts(db, now);
  const open = await openEntry(db, actor.id);
  if (!open) throw conflict('not_in', 'Эхлээд "Ирсэн" дарна уу.');
  const at = await requireAtClinic(db, actor, fix, 'out');
  await db.transaction(async (tx) => {
    await tx.update(timeEntries).set({ clockOut: now, outAccuracyM: at.accuracyM }).where(eq(timeEntries.id, open.id));
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'clock.out', 'time_entry', open.id, {
      inside: true,
      accuracyM: at.accuracyM,
      minutes: minutesBetween(open.clockIn, now),
    });
  });
  return clockState(db, now, actor);
}

/** Clinic-local month ("YYYY-MM") as a UTC range. */
export function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return { from: zonedToUtc(`${month}-01`, 0), to: zonedToUtc(`${next}-01`, 0) };
}

/** Worked minutes per person in a clinic-local month ("YYYY-MM"). Open entries are not counted. */
export async function monthMinutes(db: Db, month: string, now?: Date) {
  if (now) await closeStaleShifts(db, now);
  const { from, to } = monthRange(month);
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
