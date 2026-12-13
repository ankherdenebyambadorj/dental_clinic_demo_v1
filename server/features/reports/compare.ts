import { zonedParts, zonedToUtc } from '../../lib/time';
import type { Period } from './dashboard.service';

const DAY = 24 * 3_600_000;

/**
 * The period just before [start, end) with the same length: yesterday, the 7 days before,
 * or the same first days of last month (so a half month is compared with a half month).
 */
export function previousRange(period: Period, start: Date, end: Date): { start: Date; end: Date } {
  if (period === 'today') return { start: new Date(start.getTime() - DAY), end: start };
  if (period === 'week') return { start: new Date(start.getTime() - 7 * DAY), end: start };
  const prevStart = shiftMonth(start, -1);
  const length = end.getTime() - start.getTime();
  return { start: prevStart, end: new Date(Math.min(prevStart.getTime() + length, start.getTime())) };
}

/** The same clinic-local date and time one month earlier (day capped at 28 for short months). */
function shiftMonth(instant: Date, months: number): Date {
  const { date, minutes } = zonedParts(instant);
  const [y, m, d] = date.split('-').map(Number);
  const index = y * 12 + (m - 1) + months;
  const month = String((index % 12) + 1).padStart(2, '0');
  const day = String(Math.min(d, 28)).padStart(2, '0');
  return zonedToUtc(`${Math.floor(index / 12)}-${month}-${day}`, minutes);
}

/** Whole-number % change, or null when the previous value is 0 (no meaningful %). */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}
