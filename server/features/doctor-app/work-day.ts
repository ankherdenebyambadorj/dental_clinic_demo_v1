import type { OpeningHours } from '../../db/schema';
import { timeToMinutes } from '../../lib/time';
import type { DoctorDay } from '../appointments/booking-rules';

/** A free stretch of the doctor's day, clinic-local "HH:MM". */
export interface Gap {
  start: string;
  end: string;
  minutes: number;
}

/** Shorter free stretches are not worth showing. */
export const MIN_GAP_MINUTES = 15;

const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/**
 * The doctor's working hours on one day: the branch hours, narrowed by the doctor's own
 * hours or a dated override. Null on a day off, on Sunday and when the branch is closed.
 */
export function workingHours(
  branchHours: OpeningHours,
  doctorDay: DoctorDay | null,
  weekday: string,
): [string, string] | null {
  const branch = branchHours[weekday];
  if (weekday === 'sun' || !branch) return null;
  if (!doctorDay) return branch;
  if (doctorDay.isDayOff || !doctorDay.startTime || !doctorDay.endTime) return null;
  const start = Math.max(timeToMinutes(branch[0]), timeToMinutes(doctorDay.startTime));
  const end = Math.min(timeToMinutes(branch[1]), timeToMinutes(doctorDay.endTime));
  return start < end ? [hhmm(start), hhmm(end)] : null;
}

/**
 * Free stretches inside the working hours, between busy [start, end) minutes.
 * With `fromMinute` (today), the time already past is left out.
 */
export function freeGaps(hours: [string, string] | null, busy: [number, number][], fromMinute = 0): Gap[] {
  if (!hours) return [];
  const end = timeToMinutes(hours[1]);
  let cursor = Math.max(timeToMinutes(hours[0]), fromMinute);
  const gaps: Gap[] = [];
  const push = (from: number, to: number) => {
    if (to - from >= MIN_GAP_MINUTES) gaps.push({ start: hhmm(from), end: hhmm(to), minutes: to - from });
  };
  for (const [s, e] of [...busy].sort((a, b) => a[0] - b[0])) {
    if (s > cursor) push(cursor, Math.min(s, end));
    cursor = Math.max(cursor, e);
    if (cursor >= end) break;
  }
  if (cursor < end) push(cursor, end);
  return gaps;
}
