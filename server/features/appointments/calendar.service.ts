import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { branches, clinicHolidays, doctorSchedules, staff, staffRequests } from '../../db/schema';
import type { StaffRow } from '../auth/auth.types';
import { forbidden } from '../../lib/errors';
import { addMinutes, zonedParts, zonedToUtc } from '../../lib/time';
import { workingHours } from '../doctor-app/work-day';
import { listDayDetails } from './appointments.repository';
import { effectiveDoctorDay } from './booking-rules';

/** Why a doctor does not work on a day. Leave is an approved leave request (a day-off override). */
export type OffReason = 'dayOff' | 'holiday' | 'leave';

export interface CalendarDay {
  date: string;
  hours: [string, string] | null;
  off: OffReason | null;
  holiday: string | null;
  /** A leave request for this day still waiting for the admin. */
  leaveRequest: 'pending' | null;
  /** The same rows as the day list (GET /appointments), so the staff dialog opens from any view. */
  appointments: Awaited<ReturnType<typeof listDayDetails>>;
}

const LEAVE_NOTE = 'Чөлөө';

/** Clinic-local dates from `from`, `days` long. */
function datesFrom(from: string, days: number): string[] {
  const noon = zonedToUtc(from, 12 * 60);
  return Array.from({ length: days }, (_, n) => zonedParts(addMinutes(noon, n * 1440)).date);
}

/**
 * Each doctor's day: working hours (as booking uses them), the reason for a day off, a pending
 * leave request, and the appointments. Admin and reception get every active doctor or the one asked
 * for; a doctor gets only themselves, and asking for anyone else is refused.
 */
export async function doctorCalendar(db: Db, actor: StaffRow, from: string, days: number, doctorId?: string) {
  if (actor.role === 'doctor' && doctorId && doctorId !== actor.id) {
    throw forbidden('forbidden', 'Та зөвхөн өөрийн хуваарийг харна.');
  }
  const only = actor.role === 'doctor' ? actor.id : doctorId;
  const doctors = await db
    .select()
    .from(staff)
    .where(and(eq(staff.role, 'doctor'), eq(staff.active, true), only ? eq(staff.id, only) : undefined))
    .orderBy(asc(staff.fullName));
  const dates = datesFrom(from, days);
  const last = dates[dates.length - 1];
  const ids = doctors.map((d) => d.id);
  if (ids.length === 0) return { doctors: [] };

  const [branchRows, overrides, holidays, pending, appointments] = await Promise.all([
    db.select().from(branches),
    db
      .select()
      .from(doctorSchedules)
      .where(
        and(
          inArray(doctorSchedules.doctorId, ids),
          gte(doctorSchedules.workDate, from),
          lte(doctorSchedules.workDate, last),
        ),
      ),
    db
      .select()
      .from(clinicHolidays)
      .where(and(gte(clinicHolidays.day, from), lte(clinicHolidays.day, last))),
    db
      .select()
      .from(staffRequests)
      .where(
        and(
          inArray(staffRequests.staffId, ids),
          eq(staffRequests.kind, 'leave'),
          eq(staffRequests.status, 'pending'),
          gte(staffRequests.workDate, from),
          lte(staffRequests.workDate, last),
        ),
      ),
    listDayDetails(db, zonedToUtc(from, 0), zonedToUtc(last, 24 * 60), only),
  ]);

  const hoursOf = new Map(branchRows.map((b) => [b.id, b.openingHours]));
  const holidayOn = new Map(holidays.map((h) => [String(h.day), h.name]));
  return {
    doctors: doctors.map((d) => ({
      id: d.id,
      fullName: d.fullName,
      days: dates.map((date): CalendarDay => {
        const weekday = zonedParts(zonedToUtc(date, 12 * 60)).weekday;
        const override = overrides.find((o) => o.doctorId === d.id && String(o.workDate) === date) ?? null;
        const holiday = holidayOn.get(date) ?? null;
        const hours = holiday
          ? null
          : workingHours(
              hoursOf.get(d.branchId ?? '') ?? {},
              effectiveDoctorDay(override, d.workHours, weekday),
              weekday,
            );
        const leave = override?.isDayOff === true && override.note === LEAVE_NOTE;
        return {
          date,
          hours,
          off: holiday ? 'holiday' : hours ? null : leave ? 'leave' : 'dayOff',
          holiday,
          leaveRequest: pending.some((p) => p.staffId === d.id && p.workDate === date) ? 'pending' : null,
          appointments: appointments.filter((a) => a.doctorId === d.id && zonedParts(a.startsAt).date === date),
        };
      }),
    })),
  };
}
