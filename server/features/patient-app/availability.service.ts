import { and, eq, gte, lt, ne } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { appointments } from '../../db/schema';
import { AppError, badRequest, notFound } from '../../lib/errors';
import { addMinutes, timeToMinutes, zonedParts, zonedToUtc } from '../../lib/time';
import * as repo from '../appointments/appointments.repository';
import { resolveSlot } from '../appointments/slot.service';

export const SLOT_STEP_MINUTES = 15;
export const MAX_DAYS_AHEAD = 60;

export type TimesQuery =
  | { date: string; branchId: string; serviceId: string; doctorId?: string | null }
  | { date: string; appointmentId: string };

/**
 * Free start times on one clinic-local date, for the "one question at a time" booking and for moving.
 * Each time is checked with the same rules as booking; the final save checks again.
 */
export async function freeTimes(db: Executor, now: Date, patientId: string, q: TimesQuery): Promise<string[]> {
  const dayStart = zonedToUtc(q.date, 0);
  if (dayStart.getTime() > now.getTime() + MAX_DAYS_AHEAD * 86_400_000) {
    throw badRequest('too_far', `${MAX_DAYS_AHEAD} хоногоос хойшхи өдөр сонгох боломжгүй. Ойрын өдөр сонгоно уу.`);
  }
  let slot: { branchId: string; serviceId: string; doctorId?: string | null; exceptAppointmentId?: string };
  if ('appointmentId' in q) {
    const own = await repo.findAppointment(db, q.appointmentId);
    if (!own || own.patientId !== patientId) throw notFound('Цаг захиалга олдсонгүй. Хуудсаа шинэчилнэ үү.');
    slot = { branchId: own.branchId, serviceId: own.serviceId, doctorId: own.doctorId, exceptAppointmentId: own.id };
  } else {
    slot = { branchId: q.branchId, serviceId: q.serviceId, doctorId: q.doctorId };
  }

  const branch = await repo.findBranch(db, slot.branchId);
  if (!branch) throw badRequest('invalid_branch', 'Салбар олдсонгүй. Салбараа дахин сонгоно уу.');
  const hours = branch.openingHours[zonedParts(addMinutes(dayStart, 12 * 60)).weekday];
  if (!hours) return [];

  const busy = await patientBusy(db, patientId, dayStart, zonedToUtc(q.date, 24 * 60), slot.exceptAppointmentId);
  const result: string[] = [];
  for (let m = timeToMinutes(hours[0]); m < timeToMinutes(hours[1]); m += SLOT_STEP_MINUTES) {
    const startsAt = zonedToUtc(q.date, m);
    try {
      const s = await resolveSlot(db, now, { ...slot, startsAt });
      if (busy.some((b) => b.startsAt < s.endsAt && s.startsAt < b.endsAt)) continue;
      if (!(await repo.isDoctorFree(db, s.doctorId, s.startsAt, s.endsAt, slot.exceptAppointmentId))) continue;
      result.push(startsAt.toISOString());
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
    }
  }
  return result;
}

async function patientBusy(db: Executor, patientId: string, from: Date, to: Date, exceptId?: string) {
  return db
    .select({ startsAt: appointments.startsAt, endsAt: appointments.endsAt })
    .from(appointments)
    .where(
      and(
        eq(appointments.patientId, patientId),
        ne(appointments.status, 'cancelled'),
        gte(appointments.endsAt, from),
        lt(appointments.startsAt, to),
        exceptId ? ne(appointments.id, exceptId) : undefined,
      ),
    );
}

/** How far ahead "the nearest free time" looks. */
export const NEAREST_DAYS = 14;

/**
 * After a cancellation: the nearest free start with the same branch, service and doctor,
 * from today on. Null when nothing is free within NEAREST_DAYS.
 */
export async function nearestFreeTime(db: Executor, now: Date, patientId: string, appointmentId: string) {
  const own = await repo.findAppointment(db, appointmentId);
  if (!own || own.patientId !== patientId) throw notFound('Цаг захиалга олдсонгүй. Хуудсаа шинэчилнэ үү.');
  const today = zonedParts(now).date;
  for (let n = 0; n < NEAREST_DAYS; n += 1) {
    const date = zonedParts(addMinutes(zonedToUtc(today, 12 * 60), n * 24 * 60)).date;
    const [first] = await freeTimes(db, now, patientId, { date, appointmentId });
    if (first) {
      return { startsAt: first, branchId: own.branchId, serviceId: own.serviceId, doctorId: own.doctorId };
    }
  }
  return null;
}
