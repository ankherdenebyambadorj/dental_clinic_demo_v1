/** Display formats: money "150,000₮", dates "2026.12.05", 24-hour time, all in Asia/Ulaanbaatar. */
export const CLINIC_TZ = 'Asia/Ulaanbaatar';

export function money(amount: number): string {
  return `${Math.round(amount).toLocaleString('en-US')}₮`;
}

const partsFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: CLINIC_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
});

function parts(value: Date | string) {
  const d = typeof value === 'string' ? new Date(value) : value;
  return Object.fromEntries(partsFmt.formatToParts(d).map((p) => [p.type, p.value]));
}

/** "2026.12.05" */
export function date(value: Date | string): string {
  const p = parts(value);
  return `${p.year}.${p.month}.${p.day}`;
}

/** "09:30" */
export function time(value: Date | string): string {
  const p = parts(value);
  return `${p.hour}:${p.minute}`;
}

export function dateTime(value: Date | string): string {
  return `${date(value)} ${time(value)}`;
}

/** Clinic-local "YYYY-MM-DD" for API queries. */
export function isoDay(value: Date | string = new Date()): string {
  const p = parts(value);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Hour 0-23 in the clinic time zone. */
export function hourOf(value: Date | string): number {
  return Number(parts(value).hour);
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** "2026-12-05" -> "2026.12.05" */
export function dayLabel(day: string): string {
  return day.replaceAll('-', '.');
}

const WEEKDAYS_MN = ['Ня', 'Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя'];
export function weekdayShort(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return WEEKDAYS_MN[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

const WEEKDAYS_LONG_MN = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];
/** "2026-12-21" -> "2026.12.21, Даваа" (page headings). */
export function dayWithWeekday(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return `${dayLabel(day)}, ${WEEKDAYS_LONG_MN[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}`;
}

/** Clinic-local day "YYYY-MM-DD" and time "HH:MM" as an instant. Ulaanbaatar is UTC+8 all year. */
export function clinicInstant(day: string, hhmm: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const [h, min] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(y, m - 1, d, h - 8, min));
}
