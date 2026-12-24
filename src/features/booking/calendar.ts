import { addDays, dayLabel, weekdayShort } from '../../lib/format';
import type { DayAppointment } from '../../lib/types';

/** The «Захиалга» views: one day for every doctor, or one doctor's week or month. */
export type CalendarView = 'day' | 'week' | 'month';

export type OffReason = 'dayOff' | 'holiday' | 'leave';

/** One doctor's day from GET /appointments/calendar. */
export interface CalendarDay {
  date: string;
  hours: [string, string] | null;
  off: OffReason | null;
  holiday: string | null;
  leaveRequest: 'pending' | null;
  appointments: DayAppointment[];
}

export interface CalendarDoctor {
  id: string;
  fullName: string;
  days: CalendarDay[];
}

export const OFF_LABELS: Record<OffReason, string> = {
  dayOff: 'Амралтын өдөр',
  holiday: 'Баярын өдөр',
  leave: 'Чөлөөтэй',
};

/** Monday of the week that holds `day` (the clinic week starts on Monday). */
export function weekStart(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** The dates a view asks the server for: whole weeks, Monday to Sunday, for the month. */
export function rangeOf(view: CalendarView, day: string): { from: string; days: number } {
  if (view === 'day') return { from: day, days: 1 };
  if (view === 'week') return { from: weekStart(day), days: 7 };
  const first = `${day.slice(0, 7)}-01`;
  const lastDay = addDays(addDays(first, 32).slice(0, 7) + '-01', -1);
  const from = weekStart(first);
  const until = addDays(weekStart(lastDay), 7);
  let days = 0;
  while (addDays(from, days) < until) days += 1;
  return { from, days };
}

/** ‹ and › move one day, one week or one month. */
export function shift(view: CalendarView, day: string, step: 1 | -1): string {
  if (view === 'day') return addDays(day, step);
  if (view === 'week') return addDays(day, 7 * step);
  const [y, m] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + step, 1));
  return t.toISOString().slice(0, 10);
}

/** The heading between ‹ and ›: "Да 2026.12.14", "2026.12.14 – 12.20" or "2026 оны 12-р сар". */
export function rangeLabel(view: CalendarView, day: string): string {
  if (view === 'day') return `${weekdayShort(day)} ${dayLabel(day)}`;
  if (view === 'week') {
    const from = weekStart(day);
    return `${dayLabel(from)} – ${dayLabel(addDays(from, 6)).slice(5)}`;
  }
  return `${day.slice(0, 4)} оны ${Number(day.slice(5, 7))}-р сар`;
}
