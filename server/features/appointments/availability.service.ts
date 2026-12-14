import { and, eq, gte, lt, ne } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { appointments, branches, rooms } from '../../db/schema';
import { badRequest } from '../../lib/errors';
import { addMinutes, zonedParts, zonedToUtc } from '../../lib/time';
import { findHoliday } from '../holidays/holidays.repository';
import { checkSlotTime, effectiveDoctorDay, type SlotRefusal } from './booking-rules';
import * as repo from './appointments.repository';

/** Why a time cannot be picked, as the wizard shows it. */
export type SlotReason = 'past' | 'no_fit' | 'doctor_busy' | 'overlap' | 'no_room' | 'day_off';

export const SLOT_STEP_MINUTES = 15;

export interface AvailabilityQuery {
  date: string;
  serviceId: string;
  doctorId: string;
  patientId?: string;
  exceptAppointmentId?: string;
}

function reasonFor(refusal: SlotRefusal): SlotReason {
  if (refusal === 'in_past') return 'past';
  if (refusal === 'doctor_day_off') return 'day_off';
  return 'no_fit';
}

const overlaps = (a: { startsAt: Date; endsAt: Date }, start: Date, end: Date) => a.startsAt < end && a.endsAt > start;

/** Every 15 minutes of the doctor's branch day, each with ok or the reason it is refused. */
export async function dayAvailability(db: Db, now: Date, q: AvailabilityQuery) {
  const doctor = await repo.findDoctor(db, q.doctorId);
  if (!doctor) throw badRequest('invalid_doctor', 'Эмч олдсонгүй. Эмчээ дахин сонгоно уу.');
  const service = await repo.findService(db, q.serviceId);
  if (!service) throw badRequest('invalid_service', 'Үйлчилгээ олдсонгүй. Үйлчилгээгээ дахин сонгоно уу.');
  const branch = doctor.branchId
    ? await repo.findBranch(db, doctor.branchId)
    : ((await db.select().from(branches).where(eq(branches.active, true)).limit(1))[0] ?? null);
  if (!branch) throw badRequest('invalid_branch', 'Эмчийн салбар олдсонгүй. Админд хандана уу.');

  const dayStart = zonedToUtc(q.date, 0);
  const weekday = zonedParts(zonedToUtc(q.date, 12 * 60)).weekday;
  const hours = branch.openingHours[weekday];
  if (weekday === 'sun' || !hours) return { branchId: branch.id, closed: true, slots: [] };
  const holiday = await findHoliday(db, q.date);
  if (holiday) return { branchId: branch.id, closed: true, holiday: holiday.name, slots: [] };

  const doctorDay = effectiveDoctorDay(await repo.findDoctorDay(db, doctor.id, q.date), doctor.workHours, weekday);
  const dayEnd = zonedToUtc(q.date, 24 * 60);
  const booked = await db
    .select()
    .from(appointments)
    .where(
      and(
        lt(appointments.startsAt, dayEnd),
        gte(appointments.endsAt, dayStart),
        ne(appointments.status, 'cancelled'),
        q.exceptAppointmentId ? ne(appointments.id, q.exceptAppointmentId) : undefined,
      ),
    );
  const branchRooms = await db
    .select()
    .from(rooms)
    .where(and(eq(rooms.branchId, branch.id), eq(rooms.active, true), ne(rooms.status, 'out_of_service')));

  const [open, close] = hours.map((h) => {
    const [hh, mm] = h.split(':').map(Number);
    return hh * 60 + mm;
  });
  const slots = [];
  for (let minute = open; minute < close; minute += SLOT_STEP_MINUTES) {
    const startsAt = zonedToUtc(q.date, minute);
    const endsAt = addMinutes(startsAt, service.minutes);
    const refusal = checkSlotTime({ startsAt, endsAt, now, openingHours: branch.openingHours, doctorDay });
    let reason: SlotReason | null = doctorDay?.isDayOff ? 'day_off' : refusal ? reasonFor(refusal) : null;
    const here = booked.filter((a) => overlaps(a, startsAt, endsAt));
    if (!reason && here.some((a) => a.doctorId === doctor.id)) reason = 'doctor_busy';
    if (!reason && q.patientId && here.some((a) => a.patientId === q.patientId)) reason = 'overlap';
    if (!reason && !branchRooms.some((r) => !here.some((a) => a.roomId === r.id))) reason = 'no_room';
    const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
    slots.push({ startsAt: startsAt.toISOString(), time, ok: reason === null, reason });
  }
  return { branchId: branch.id, closed: false, slots };
}
