import { and, asc, eq, sql } from 'drizzle-orm';
import type { Db, Executor } from '../../db/client';
import { branches, patients, services } from '../../db/schema';
import { PUBLIC_ACTOR, writeAudit } from '../../lib/audit';
import { AppError, badRequest, conflict } from '../../lib/errors';
import { zonedParts, zonedToUtc } from '../../lib/time';
import { BRANDING_BUCKET, type FileStorage } from '../../storage/storage';
import * as appointmentsRepo from '../appointments/appointments.repository';
import { isHoliday } from '../holidays/holidays.repository';
import { createRequest } from '../appointments/patient-appointments.service';
import * as repo from './booking.repository';
import { computeFreeSlots, type FreeSlot } from './free-slots';

export const MAX_OPEN_REQUESTS_PER_PHONE = 2;
/** How far ahead the public page may look for free times. */
export const MAX_DAYS_AHEAD = 60;

export const SLOT_TAKEN_MESSAGE = 'Энэ цагийг саяхан өөр хүн захиалчихлаа. Өөр цаг сонгоно уу.';
/** Overlap refusals become one message, so the reply never tells whose time it was. */
const SLOT_TAKEN_CODES = new Set(['doctor_busy', 'room_busy', 'patient_busy', 'no_free_doctor', 'no_free_room']);

/** Branches, services and doctors for booking. Doctor photos are public branding files. */
export async function bookingOptions(db: Db, storage: FileStorage) {
  const b = await db
    .select({
      id: branches.id,
      name: branches.name,
      address: branches.address,
      phone: branches.phone,
      hours: branches.openingHours,
    })
    .from(branches)
    .where(eq(branches.active, true))
    .orderBy(asc(branches.name));
  const s = await db
    .select({ id: services.id, name: services.name, minutes: services.minutes, price: services.price })
    .from(services)
    .where(eq(services.active, true))
    .orderBy(asc(services.name));
  const d = await repo.listActiveDoctors(db);
  return {
    branches: b,
    services: s,
    doctors: d.map(({ photoPath, ...doc }) => ({
      ...doc,
      photoUrl: photoPath ? storage.publicUrl(BRANDING_BUCKET, photoPath) : null,
    })),
  };
}

export interface SlotQuery {
  branchId: string;
  serviceId: string;
  doctorId?: string | null;
  /** Clinic-local YYYY-MM-DD. */
  date: string;
}

async function checkChoices(db: Executor, q: { branchId: string; serviceId: string; doctorId?: string | null }) {
  const branch = await appointmentsRepo.findBranch(db, q.branchId);
  if (!branch) throw badRequest('invalid_branch', 'Салбар олдсонгүй. Салбараа дахин сонгоно уу.');
  const service = await appointmentsRepo.findService(db, q.serviceId);
  if (!service) throw badRequest('invalid_service', 'Үйлчилгээ олдсонгүй. Үйлчилгээгээ дахин сонгоно уу.');
  if (q.doctorId) {
    const doctor = await appointmentsRepo.findDoctor(db, q.doctorId);
    if (!doctor || doctor.branchId !== branch.id) {
      throw badRequest('invalid_doctor', 'Энэ салбарт ийм эмч алга. Эмчээ дахин сонгоно уу.');
    }
  }
  return { branch, service };
}

/** Real free start times of one day: rule 1, doctor and room overlaps. */
export async function freeSlots(db: Db, now: Date, q: SlotQuery): Promise<FreeSlot[]> {
  const today = zonedParts(now).date;
  const last = zonedParts(new Date(now.getTime() + MAX_DAYS_AHEAD * 86_400_000)).date;
  if (q.date > last) {
    throw badRequest('date_too_far', `${MAX_DAYS_AHEAD} хоногийн дотор огноо сонгоно уу.`);
  }
  if (q.date < today) return [];
  const { branch, service } = await checkChoices(db, q);
  if (await isHoliday(db, q.date)) return [];
  const doctors = q.doctorId ? [{ id: q.doctorId }] : await appointmentsRepo.listBranchDoctors(db, branch.id);
  const doctorIds = doctors.map((d) => d.id);
  const rooms = await repo.listUsableRooms(db, branch.id);
  const days = await repo.listDoctorDays(db, doctorIds, q.date);
  const busy = await repo.listBusy(
    db,
    zonedToUtc(q.date, 0),
    zonedToUtc(q.date, 24 * 60),
    doctorIds,
    rooms.map((r) => r.id),
  );
  return computeFreeSlots({
    date: q.date,
    now,
    serviceMinutes: service.minutes,
    openingHours: branch.openingHours,
    doctors: doctorIds.map((id) => ({
      id,
      day: days.find((d) => d.doctorId === id) ?? null,
      busy: busy.filter((x) => x.doctorId === id),
    })),
    rooms: rooms.map((r) => ({ busy: busy.filter((x) => x.roomId === r.id) })),
  });
}

export interface OnlineBookingInput {
  branchId: string;
  serviceId: string;
  doctorId?: string | null;
  startsAt: Date;
  fullName: string;
  phone: string;
}

/**
 * Rule 7: no sign-in; at most 2 upcoming online bookings per phone. Every choice is checked again.
 * Public requests of one branch are serialised, so "any doctor" picks the next free doctor
 * instead of failing; the database exclusion constraints still guard every save.
 */
export async function bookOnline(db: Db, now: Date, input: OnlineBookingInput) {
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'booking:' + input.phone}))`);
      if ((await appointmentsRepo.countOpenRequestsByPhone(tx, input.phone, now)) >= MAX_OPEN_REQUESTS_PER_PHONE) {
        throw conflict(
          'too_many_open_requests',
          `Энэ дугаараар ${MAX_OPEN_REQUESTS_PER_PHONE} онлайн захиалга бүртгэлтэй байна. Нэмэлт цаг авах бол эмнэлэг рүү утсаар холбогдоно уу.`,
        );
      }
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'booking-branch:' + input.branchId}))`);
      await checkChoices(tx, input);
      const patient = await findOrCreatePatient(tx, input.fullName, input.phone);
      return createRequest(tx, now, PUBLIC_ACTOR, patient.id, 'online', input);
    });
  } catch (err) {
    if (err instanceof AppError && SLOT_TAKEN_CODES.has(err.code)) throw conflict('slot_taken', SLOT_TAKEN_MESSAGE);
    throw err;
  }
}

async function findOrCreatePatient(tx: Executor, fullName: string, phone: string) {
  const [existing] = await tx
    .select({ id: patients.id })
    .from(patients)
    .where(and(eq(patients.phone, phone), sql`lower(${patients.fullName}) = lower(${fullName})`))
    .limit(1);
  if (existing) return existing;
  const [created] = await tx.insert(patients).values({ fullName, phone }).returning({ id: patients.id });
  await writeAudit(tx, PUBLIC_ACTOR, 'patient.create', 'patient', created.id, { source: 'online' });
  return created;
}
