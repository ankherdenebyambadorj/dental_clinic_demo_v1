import { and, asc, eq, gte, inArray, isNull, lt, ne, notInArray, or, sql } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import {
  appointments,
  branches,
  doctorSchedules,
  invoices,
  patients,
  rooms,
  services,
  staff,
  visits,
} from '../../db/schema';

export type AppointmentRow = typeof appointments.$inferSelect;
export type NewAppointment = typeof appointments.$inferInsert;

export async function findAppointment(db: Executor, id: string, opts: { lock?: boolean } = {}) {
  const q = db.select().from(appointments).where(eq(appointments.id, id));
  const [row] = opts.lock ? await q.for('update') : await q;
  return row ?? null;
}

export async function insertAppointment(db: Executor, values: NewAppointment) {
  const [row] = await db.insert(appointments).values(values).returning();
  return row;
}

export async function updateAppointment(db: Executor, id: string, values: Partial<NewAppointment>) {
  const [row] = await db
    .update(appointments)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(appointments.id, id))
    .returning();
  return row;
}

export async function findBranch(db: Executor, id: string) {
  const [row] = await db
    .select()
    .from(branches)
    .where(and(eq(branches.id, id), eq(branches.active, true)));
  return row ?? null;
}

export async function findRoom(db: Executor, id: string) {
  const [row] = await db
    .select()
    .from(rooms)
    .where(and(eq(rooms.id, id), eq(rooms.active, true)));
  return row ?? null;
}

export async function findService(db: Executor, id: string) {
  const [row] = await db
    .select()
    .from(services)
    .where(and(eq(services.id, id), eq(services.active, true)));
  return row ?? null;
}

export async function findDoctor(db: Executor, id: string) {
  const [row] = await db
    .select()
    .from(staff)
    .where(and(eq(staff.id, id), eq(staff.role, 'doctor'), eq(staff.active, true)));
  return row ?? null;
}

export async function patientExists(db: Executor, id: string): Promise<boolean> {
  const [row] = await db.select({ id: patients.id }).from(patients).where(eq(patients.id, id));
  return Boolean(row);
}

export async function findDoctorDay(db: Executor, doctorId: string, workDate: string) {
  const [row] = await db
    .select()
    .from(doctorSchedules)
    .where(and(eq(doctorSchedules.doctorId, doctorId), eq(doctorSchedules.workDate, workDate)));
  return row ?? null;
}

export async function listBranchDoctors(db: Executor, branchId: string) {
  return db
    .select()
    .from(staff)
    .where(and(eq(staff.role, 'doctor'), eq(staff.active, true), eq(staff.branchId, branchId)))
    .orderBy(asc(staff.createdAt));
}

const overlaps = (startsAt: Date, endsAt: Date) =>
  sql`tstzrange(${appointments.startsAt}, ${appointments.endsAt}, '[)') && tstzrange(${startsAt.toISOString()}::timestamptz, ${endsAt.toISOString()}::timestamptz, '[)')`;

export async function isDoctorFree(db: Executor, doctorId: string, startsAt: Date, endsAt: Date, exceptId?: string) {
  const [row] = await db
    .select({ id: appointments.id })
    .from(appointments)
    .where(
      and(
        eq(appointments.doctorId, doctorId),
        ne(appointments.status, 'cancelled'),
        overlaps(startsAt, endsAt),
        exceptId ? ne(appointments.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  return !row;
}

/** Active rooms of the branch with no overlapping appointment, current room first. */
export async function findFreeRoom(
  db: Executor,
  branchId: string,
  startsAt: Date,
  endsAt: Date,
  opts: { preferRoomId?: string; exceptAppointmentId?: string } = {},
) {
  const busy = db
    .select({ roomId: appointments.roomId })
    .from(appointments)
    .where(
      and(
        ne(appointments.status, 'cancelled'),
        overlaps(startsAt, endsAt),
        opts.exceptAppointmentId ? ne(appointments.id, opts.exceptAppointmentId) : undefined,
      ),
    );
  const candidates = await db
    .select()
    .from(rooms)
    .where(
      and(
        eq(rooms.branchId, branchId),
        eq(rooms.active, true),
        ne(rooms.status, 'out_of_service'),
        notInArray(rooms.id, busy),
      ),
    )
    .orderBy(asc(rooms.name));
  return candidates.find((r) => r.id === opts.preferRoomId) ?? candidates[0] ?? null;
}

export async function listAppointmentsBetween(db: Executor, from: Date, to: Date, doctorId?: string) {
  return db
    .select()
    .from(appointments)
    .where(
      and(
        gte(appointments.startsAt, from),
        lt(appointments.startsAt, to),
        doctorId ? eq(appointments.doctorId, doctorId) : undefined,
      ),
    )
    .orderBy(asc(appointments.startsAt));
}

/** No-shows and late cancels of a patient since `since` (rule 4 flag). */
export async function countStrikes(db: Executor, patientId: string, since: Date): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(appointments)
    .where(
      and(
        eq(appointments.patientId, patientId),
        gte(appointments.startsAt, since),
        or(eq(appointments.noShow, true), eq(appointments.lateCancel, true)),
      ),
    );
  return row.n;
}

/** Upcoming open online and app bookings of every patient with this phone (rule 7). */
export async function countOpenRequestsByPhone(db: Executor, phone: string, now: Date): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .where(
      and(
        eq(patients.phone, phone),
        inArray(appointments.status, ['requested', 'confirmed']),
        ne(appointments.source, 'staff'),
        gte(appointments.startsAt, now),
      ),
    );
  return row.n;
}

export async function listTodayReminderCandidates(db: Executor, from: Date, to: Date) {
  return db
    .select()
    .from(appointments)
    .where(
      and(
        gte(appointments.startsAt, from),
        lt(appointments.startsAt, to),
        inArray(appointments.status, ['requested', 'confirmed']),
      ),
    )
    .orderBy(asc(appointments.startsAt));
}

export async function listInformNeeded(db: Executor) {
  return db.select().from(appointments).where(eq(appointments.informNeeded, true)).orderBy(asc(appointments.startsAt));
}

export async function listPatientAppointments(db: Executor, patientId: string) {
  return db
    .select({
      appointment: appointments,
      branchName: branches.name,
      doctorName: staff.fullName,
      serviceName: services.name,
    })
    .from(appointments)
    .innerJoin(branches, eq(branches.id, appointments.branchId))
    .innerJoin(staff, eq(staff.id, appointments.doctorId))
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .where(eq(appointments.patientId, patientId))
    .orderBy(asc(appointments.startsAt));
}

export async function doctorHasPatient(db: Executor, doctorId: string, patientId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: appointments.id })
    .from(appointments)
    .where(and(eq(appointments.doctorId, doctorId), eq(appointments.patientId, patientId)))
    .limit(1);
  return Boolean(row);
}

/** One day for the staff screens: each appointment with the names and price the tiles show. */
export async function listDayDetails(db: Executor, from: Date, to: Date, doctorId?: string) {
  const rows = await db
    .select({
      appointment: appointments,
      patientName: patients.fullName,
      patientPhone: patients.phone,
      allergy: patients.allergy,
      serviceName: services.name,
      price: services.price,
      doctorName: staff.fullName,
      roomName: rooms.name,
      visitId: visits.id,
      visitStartedAt: visits.startedAt,
      visitFinishedAt: visits.finishedAt,
      invoiceId: invoices.id,
    })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .innerJoin(staff, eq(staff.id, appointments.doctorId))
    .innerJoin(rooms, eq(rooms.id, appointments.roomId))
    .leftJoin(visits, eq(visits.appointmentId, appointments.id))
    .leftJoin(invoices, and(eq(invoices.visitId, visits.id), isNull(invoices.voidedAt)))
    .where(
      and(
        gte(appointments.startsAt, from),
        lt(appointments.startsAt, to),
        doctorId ? eq(appointments.doctorId, doctorId) : undefined,
      ),
    )
    .orderBy(asc(appointments.startsAt));
  return rows.map(({ appointment, ...extra }) => ({ ...appointment, ...extra }));
}
