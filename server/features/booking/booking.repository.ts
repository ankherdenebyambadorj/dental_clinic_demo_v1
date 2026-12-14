import { and, asc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { appointments, doctorSchedules, rooms, staff } from '../../db/schema';
import type { Interval } from './free-slots';

export async function listActiveDoctors(db: Executor) {
  return db
    .select({
      id: staff.id,
      fullName: staff.fullName,
      branchId: staff.branchId,
      photoPath: staff.photoPath,
      qualifications: staff.qualifications,
      experienceYears: staff.experienceYears,
    })
    .from(staff)
    .where(and(eq(staff.role, 'doctor'), eq(staff.active, true)))
    .orderBy(asc(staff.fullName));
}

export async function listDoctorDays(db: Executor, doctorIds: string[], workDate: string) {
  if (doctorIds.length === 0) return [];
  return db
    .select()
    .from(doctorSchedules)
    .where(and(inArray(doctorSchedules.doctorId, doctorIds), eq(doctorSchedules.workDate, workDate)));
}

export async function listUsableRooms(db: Executor, branchId: string) {
  return db
    .select({ id: rooms.id })
    .from(rooms)
    .where(and(eq(rooms.branchId, branchId), eq(rooms.active, true), ne(rooms.status, 'out_of_service')));
}

/** Non-cancelled appointments in [from, to) of these doctors or rooms. */
export async function listBusy(db: Executor, from: Date, to: Date, doctorIds: string[], roomIds: string[]) {
  if (doctorIds.length === 0 && roomIds.length === 0) return [];
  const range = sql`tstzrange(${appointments.startsAt}, ${appointments.endsAt}, '[)') && tstzrange(${from.toISOString()}::timestamptz, ${to.toISOString()}::timestamptz, '[)')`;
  const rows = await db
    .select({
      doctorId: appointments.doctorId,
      roomId: appointments.roomId,
      startsAt: appointments.startsAt,
      endsAt: appointments.endsAt,
    })
    .from(appointments)
    .where(
      and(
        ne(appointments.status, 'cancelled'),
        range,
        or(
          doctorIds.length ? inArray(appointments.doctorId, doctorIds) : undefined,
          roomIds.length ? inArray(appointments.roomId, roomIds) : undefined,
        ),
      ),
    );
  return rows satisfies (Interval & { doctorId: string; roomId: string })[];
}
