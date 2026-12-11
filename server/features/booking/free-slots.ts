import type { OpeningHours } from '../../db/schema';
import { addMinutes, timeToMinutes, zonedParts, zonedToUtc } from '../../lib/time';
import { checkSlotTime, type DoctorDay } from '../appointments/booking-rules';

export const SLOT_STEP_MINUTES = 15;

export interface Interval {
  startsAt: Date;
  endsAt: Date;
}

export interface FreeSlotInput {
  /** Clinic-local date, YYYY-MM-DD. */
  date: string;
  now: Date;
  serviceMinutes: number;
  openingHours: OpeningHours;
  /** The chosen doctor, or every doctor of the branch for "any doctor". */
  doctors: { id: string; day: DoctorDay | null; busy: Interval[] }[];
  /** Usable rooms of the branch with their busy times. */
  rooms: { busy: Interval[] }[];
}

export interface FreeSlot {
  /** UTC instant. */
  startsAt: string;
  /** Clinic-local "HH:MM". */
  time: string;
}

const overlaps = (a: Interval, b: Interval) => a.startsAt < b.endsAt && b.startsAt < a.endsAt;
const isFree = (busy: Interval[], slot: Interval) => !busy.some((x) => overlaps(x, slot));
const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/**
 * Starts that pass booking rule 1 for at least one doctor who is free, with a free room.
 * The same rules are checked again when the request is saved.
 */
export function computeFreeSlots(input: FreeSlotInput): FreeSlot[] {
  const weekday = zonedParts(zonedToUtc(input.date, 12 * 60)).weekday;
  const hours = input.openingHours[weekday];
  if (!hours) return [];
  const slots: FreeSlot[] = [];
  for (let m = timeToMinutes(hours[0]); m < timeToMinutes(hours[1]); m += SLOT_STEP_MINUTES) {
    const startsAt = zonedToUtc(input.date, m);
    const slot = { startsAt, endsAt: addMinutes(startsAt, input.serviceMinutes) };
    const fits = (day: DoctorDay | null) =>
      checkSlotTime({ ...slot, now: input.now, openingHours: input.openingHours, doctorDay: day }) === null;
    const doctorFree = input.doctors.some((d) => fits(d.day) && isFree(d.busy, slot));
    const roomFree = input.rooms.some((r) => isFree(r.busy, slot));
    if (doctorFree && roomFree) slots.push({ startsAt: startsAt.toISOString(), time: hhmm(m) });
  }
  return slots;
}
