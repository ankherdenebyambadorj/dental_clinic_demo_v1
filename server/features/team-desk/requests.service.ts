import { and, asc, desc, eq, gte, inArray, lt, ne } from 'drizzle-orm';
import type { Db, Executor } from '../../db/client';
import { appointments, branches, doctorSchedules, staff, staffRequests, type StaffRequestKind } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors';
import { addMinutes, zonedParts, zonedToUtc } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';

const actorOf = (s: StaffRow) => ({ kind: 'staff' as const, id: s.id });
const SCHEDULE_DAYS = 14;
const OPEN = ['pending', 'approved'] as const;

export async function createRequest(
  db: Db,
  now: Date,
  actor: StaffRow,
  input: { kind: StaffRequestKind; workDate: string; swapStaffId?: string | null; reason: string },
) {
  if (input.workDate < zonedParts(now).date) {
    throw badRequest('date_in_past', 'Өнөөдөр эсвэл ирэх өдрийг сонгоно уу.');
  }
  if (input.kind === 'swap') {
    if (actor.role !== 'doctor') throw badRequest('swap_doctors_only', 'Ээлж солих нь эмч нарын хооронд л боломжтой.');
    if (!input.swapStaffId || input.swapStaffId === actor.id) {
      throw badRequest('invalid_swap', 'Ээлж солих өөр эмчээ сонгоно уу.');
    }
    const [other] = await db
      .select()
      .from(staff)
      .where(and(eq(staff.id, input.swapStaffId), eq(staff.role, 'doctor'), eq(staff.active, true)));
    if (!other || other.branchId !== actor.branchId) {
      throw badRequest('invalid_swap', 'Ижил салбарын эмчийг сонгоно уу.');
    }
  }
  const [existing] = await db
    .select({ id: staffRequests.id })
    .from(staffRequests)
    .where(
      and(
        eq(staffRequests.staffId, actor.id),
        eq(staffRequests.workDate, input.workDate),
        inArray(staffRequests.status, [...OPEN]),
      ),
    );
  if (existing) throw conflict('request_exists', 'Энэ өдөр таны хүсэлт аль хэдийн байна.');
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(staffRequests)
      .values({
        staffId: actor.id,
        kind: input.kind,
        workDate: input.workDate,
        swapStaffId: input.kind === 'swap' ? input.swapStaffId : null,
        reason: input.reason,
      })
      .returning();
    await writeAudit(tx, actorOf(actor), 'staff_request.create', 'staff_request', row.id, {
      kind: input.kind,
      workDate: input.workDate,
    });
    return row;
  });
}

export async function myRequests(db: Db, actor: StaffRow) {
  return db
    .select()
    .from(staffRequests)
    .where(eq(staffRequests.staffId, actor.id))
    .orderBy(desc(staffRequests.workDate))
    .limit(50);
}

/** Admin list: pending first, then the latest decided. */
export async function allRequests(db: Db) {
  const rows = await db
    .select({ request: staffRequests, name: staff.fullName, role: staff.role })
    .from(staffRequests)
    .innerJoin(staff, eq(staff.id, staffRequests.staffId))
    .orderBy(asc(staffRequests.status), desc(staffRequests.createdAt))
    .limit(100);
  const swapIds = rows.map((r) => r.request.swapStaffId).filter((x): x is string => x !== null);
  const names = swapIds.length
    ? await db.select({ id: staff.id, name: staff.fullName }).from(staff).where(inArray(staff.id, swapIds))
    : [];
  return rows
    .map((r) => ({
      ...r.request,
      staffName: r.name,
      role: r.role,
      swapStaffName: names.find((n) => n.id === r.request.swapStaffId)?.name ?? null,
    }))
    .sort((a, b) => Number(a.status !== 'pending') - Number(b.status !== 'pending'));
}

export async function cancelRequest(db: Db, actor: StaffRow, id: string) {
  const [row] = await db.select().from(staffRequests).where(eq(staffRequests.id, id));
  if (!row || row.staffId !== actor.id) throw notFound('Хүсэлт олдсонгүй.');
  if (row.status !== 'pending') throw conflict('already_decided', 'Шийдвэрлэсэн хүсэлтийг цуцлах боломжгүй.');
  return db.transaction(async (tx) => {
    const [saved] = await tx
      .update(staffRequests)
      .set({ status: 'cancelled' })
      .where(eq(staffRequests.id, id))
      .returning();
    await writeAudit(tx, actorOf(actor), 'staff_request.cancel', 'staff_request', id, {});
    return saved;
  });
}

async function hasAppointments(db: Executor, doctorId: string, workDate: string) {
  const from = zonedToUtc(workDate, 0);
  const [row] = await db
    .select({ id: appointments.id })
    .from(appointments)
    .where(
      and(
        eq(appointments.doctorId, doctorId),
        ne(appointments.status, 'cancelled'),
        gte(appointments.startsAt, from),
        lt(appointments.startsAt, addMinutes(from, 24 * 60)),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** The hours a doctor works that day: a special-hours row, else the branch hours. */
async function doctorHours(db: Executor, doctor: StaffRow, workDate: string): Promise<[string, string] | null> {
  const [day] = await db
    .select()
    .from(doctorSchedules)
    .where(and(eq(doctorSchedules.doctorId, doctor.id), eq(doctorSchedules.workDate, workDate)));
  if (day?.isDayOff) return null;
  if (day?.startTime && day.endTime) return [day.startTime.slice(0, 5), day.endTime.slice(0, 5)];
  if (!doctor.branchId) return null;
  const [branch] = await db.select().from(branches).where(eq(branches.id, doctor.branchId));
  const weekday = zonedParts(zonedToUtc(workDate, 12 * 60)).weekday;
  return branch?.openingHours[weekday] ?? null;
}

async function setDay(tx: Executor, doctorId: string, workDate: string, hours: [string, string] | null, note: string) {
  const values = {
    doctorId,
    workDate,
    isDayOff: hours === null,
    startTime: hours?.[0] ?? null,
    endTime: hours?.[1] ?? null,
    note,
  };
  await tx
    .insert(doctorSchedules)
    .values(values)
    .onConflictDoUpdate({ target: [doctorSchedules.doctorId, doctorSchedules.workDate], set: values });
}

/**
 * Admin decision. Approving a doctor's leave makes the day a day off, so online slots close;
 * a swap gives the doctor's hours that day to the other doctor. A doctor with appointments
 * that day must have them moved first.
 */
export async function decideRequest(db: Db, now: Date, actor: StaffRow, id: string, approve: boolean, note: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(staffRequests).where(eq(staffRequests.id, id)).for('update');
    if (!row) throw notFound('Хүсэлт олдсонгүй.');
    if (row.status !== 'pending') throw conflict('already_decided', 'Энэ хүсэлтийг аль хэдийн шийдвэрлэсэн.');
    if (row.staffId === actor.id) throw forbidden('own_request', 'Өөрийн хүсэлтийг өөр админ шийдвэрлэнэ.');
    if (approve) {
      const [person] = await tx.select().from(staff).where(eq(staff.id, row.staffId));
      if (person.role === 'doctor') {
        if (await hasAppointments(tx, person.id, row.workDate)) {
          throw conflict(
            'has_appointments',
            'Тэр өдөр эмчид захиалга байна. Эхлээд цагуудыг өөр эмч эсвэл өдөр рүү шилжүүлнэ үү.',
          );
        }
        const hours = await doctorHours(tx, person, row.workDate);
        await setDay(tx, person.id, row.workDate, null, row.kind === 'leave' ? 'Чөлөө' : 'Ээлж солилт');
        if (row.kind === 'swap' && row.swapStaffId && hours) {
          await setDay(tx, row.swapStaffId, row.workDate, hours, 'Ээлж солилт');
        }
      }
    }
    const [saved] = await tx
      .update(staffRequests)
      .set({ status: approve ? 'approved' : 'rejected', decidedBy: actor.id, decidedAt: now, decideNote: note })
      .where(eq(staffRequests.id, id))
      .returning();
    await writeAudit(
      tx,
      actorOf(actor),
      approve ? 'staff_request.approve' : 'staff_request.reject',
      'staff_request',
      id,
      {
        kind: row.kind,
        workDate: row.workDate,
      },
    );
    return saved;
  });
}

/** My next two weeks: working hours or a day off, and my own requests. */
export async function mySchedule(db: Db, now: Date, actor: StaffRow) {
  const today = zonedParts(now).date;
  const dates = Array.from(
    { length: SCHEDULE_DAYS },
    (_, n) => zonedParts(addMinutes(zonedToUtc(today, 12 * 60), n * 1440)).date,
  );
  const requests = await myRequests(db, actor);
  const days = [];
  for (const date of dates) {
    const hours = actor.role === 'doctor' ? await doctorHours(db, actor, date) : await ownHours(db, actor, date);
    const request = requests.find((r) => r.workDate === date && r.status !== 'cancelled') ?? null;
    const onLeave = request?.status === 'approved' && request.kind === 'leave';
    days.push({
      date,
      off: hours === null || onLeave,
      hours: onLeave ? null : hours,
      request: request && { kind: request.kind, status: request.status },
    });
  }
  return days;
}

/** Admin and reception: their own weekly hours once set (a missing weekday is a day off), else the branch hours. */
async function ownHours(db: Executor, actor: StaffRow, date: string): Promise<[string, string] | null> {
  if (Object.keys(actor.workHours).length === 0) return branchHours(db, actor.branchId, date);
  return actor.workHours[zonedParts(zonedToUtc(date, 12 * 60)).weekday] ?? null;
}

async function branchHours(db: Executor, branchId: string | null, date: string): Promise<[string, string] | null> {
  if (!branchId) return null;
  const [branch] = await db.select().from(branches).where(eq(branches.id, branchId));
  return branch?.openingHours[zonedParts(zonedToUtc(date, 12 * 60)).weekday] ?? null;
}
