import type { AppointmentStatus } from '../../db/schema';
import { badRequest } from '../../lib/errors';
import { zonedParts } from '../../lib/time';

export const REMINDER_LEAD_OPTIONS = [5, 10, 15, 30] as const;
export const SNOOZE_MINUTES = 5;

export interface ReminderCandidate {
  status: AppointmentStatus;
  startsAt: Date;
  calledAt: Date | null;
  snoozedUntil: Date | null;
}

/** Rule 5: today's requested/confirmed appointment that starts within the lead time. */
export function isCallDue(a: ReminderCandidate, now: Date, leadMinutes: number): boolean {
  if (a.status !== 'requested' && a.status !== 'confirmed') return false;
  if (a.calledAt) return false;
  if (a.snoozedUntil && a.snoozedUntil > now) return false;
  if (zonedParts(a.startsAt).date !== zonedParts(now).date) return false;
  const minutesLeft = (a.startsAt.getTime() - now.getTime()) / 60_000;
  return minutesLeft >= 0 && minutesLeft <= leadMinutes;
}

export function parseLeadMinutes(value: unknown, fallback: number): number {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!(REMINDER_LEAD_OPTIONS as readonly number[]).includes(n)) {
    throw badRequest('invalid_lead', 'Сануулах хугацаа 5, 10, 15 эсвэл 30 минут байна.');
  }
  return n;
}
