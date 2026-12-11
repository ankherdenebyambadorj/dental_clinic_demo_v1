import { and, asc, eq, gte, lt, ne } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { appointments, branches, patients, rooms, services, staff, visits } from '../../db/schema';

/**
 * The doctor's own appointments in [from, to), with what the doctor app shows.
 * No phone numbers and no prices: reception handles calls and money.
 */
export async function listDoctorAppointments(db: Executor, doctorId: string, from: Date, to: Date) {
  return db
    .select({
      id: appointments.id,
      startsAt: appointments.startsAt,
      endsAt: appointments.endsAt,
      status: appointments.status,
      patientId: appointments.patientId,
      patientName: patients.fullName,
      allergy: patients.allergy,
      serviceName: services.name,
      roomName: rooms.name,
      visitId: visits.id,
      visitStatus: visits.status,
    })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .innerJoin(rooms, eq(rooms.id, appointments.roomId))
    .leftJoin(visits, eq(visits.appointmentId, appointments.id))
    .where(
      and(
        eq(appointments.doctorId, doctorId),
        gte(appointments.startsAt, from),
        lt(appointments.startsAt, to),
        ne(appointments.status, 'cancelled'),
      ),
    )
    .orderBy(asc(appointments.startsAt));
}

export async function findDoctorBranch(db: Executor, branchId: string | null) {
  const [row] = branchId
    ? await db.select().from(branches).where(eq(branches.id, branchId))
    : await db.select().from(branches).where(eq(branches.active, true)).orderBy(asc(branches.createdAt)).limit(1);
  return row ?? null;
}

export async function findStaff(db: Executor, id: string) {
  const [row] = await db.select().from(staff).where(eq(staff.id, id));
  return row ?? null;
}
