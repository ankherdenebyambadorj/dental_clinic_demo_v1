import { zonedParts, zonedToUtc } from '../../lib/time';

/** "2026-11" → the next month "2026-12". */
export function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

/** "2026-12" → "2026-11". */
export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** The clinic-local month that contains `now`. */
export function monthOf(now: Date): string {
  return zonedParts(now).date.slice(0, 7);
}

/** UTC instants of the clinic-local month [start, end). */
export function monthRange(month: string): { start: Date; end: Date } {
  return { start: zonedToUtc(`${month}-01`, 0), end: zonedToUtc(`${nextMonth(month)}-01`, 0) };
}

/** True once the month is over in clinic time. */
export function monthIsOver(month: string, now: Date): boolean {
  return monthOf(now) > month;
}
