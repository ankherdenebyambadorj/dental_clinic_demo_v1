export const CLINIC_TIME_ZONE = 'Asia/Ulaanbaatar';

export type WeekdayKey = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export interface ZonedParts {
  /** YYYY-MM-DD in the clinic time zone. */
  date: string;
  /** Minutes since local midnight. */
  minutes: number;
  weekday: WeekdayKey;
}

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: CLINIC_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
});

export function zonedParts(instant: Date): ZonedParts {
  const parts = Object.fromEntries(formatter.formatToParts(instant).map((p) => [p.type, p.value]));
  const weekday = String(parts.weekday).toLowerCase().slice(0, 3) as WeekdayKey;
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    weekday,
  };
}

function offsetMs(instant: Date): number {
  const p = Object.fromEntries(formatter.formatToParts(instant).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Converts a clinic-local date (YYYY-MM-DD) and minutes since midnight to a UTC instant. */
export function zonedToUtc(date: string, minutes: number): Date {
  const [y, m, d] = date.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, minutes);
  const first = guess - offsetMs(new Date(guess));
  return new Date(guess - offsetMs(new Date(first)));
}

/** "09:30" or "09:30:00" -> 570 */
export function timeToMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

export function addMinutes(instant: Date, minutes: number): Date {
  return new Date(instant.getTime() + minutes * 60_000);
}

/** Clinic-local start and end (exclusive) of the day that contains `instant`. */
export function clinicDayRange(instant: Date): { start: Date; end: Date } {
  const { date } = zonedParts(instant);
  return { start: zonedToUtc(date, 0), end: zonedToUtc(date, 24 * 60) };
}

export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

/** "2026.12.05 14:30" in the clinic time zone. */
export function formatClinicDateTime(instant: Date): string {
  const { date, minutes } = zonedParts(instant);
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  return `${date.replaceAll('-', '.')} ${hh}:${mm}`;
}
