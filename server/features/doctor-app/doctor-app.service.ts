import type { Db } from '../../db/client';
import { notFound } from '../../lib/errors';
import { zonedParts, zonedToUtc } from '../../lib/time';
import type { FileStorage } from '../../storage/storage';
import { effectiveDoctorDay } from '../appointments/booking-rules';
import { findDoctorDay } from '../appointments/appointments.repository';
import type { StaffRow } from '../auth/auth.types';
import { photoUrl } from '../profile/profile.routes';
import * as repo from './doctor-app.repository';
import { freeGaps, workingHours } from './work-day';

/** "YYYY-MM-DD" plus n days. */
function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/**
 * The signed-in doctor's days from `from`: working hours, own appointments (cancelled
 * left out) and free gaps. Today's gaps start from now.
 */
export async function schedule(db: Db, now: Date, actor: StaffRow, from: string, days: number) {
  const branch = await repo.findDoctorBranch(db, actor.branchId);
  const rows = await repo.listDoctorAppointments(db, actor.id, zonedToUtc(from, 0), zonedToUtc(addDays(from, days), 0));
  const today = zonedParts(now);
  const result = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const weekday = zonedParts(zonedToUtc(date, 12 * 60)).weekday;
    const doctorDay = effectiveDoctorDay(await findDoctorDay(db, actor.id, date), actor.workHours, weekday);
    const hours = branch ? workingHours(branch.openingHours, doctorDay, weekday) : null;
    const appointments = rows.filter((a) => zonedParts(a.startsAt).date === date);
    const busy = appointments.map((a): [number, number] => {
      const start = zonedParts(a.startsAt).minutes;
      return [start, start + Math.round((a.endsAt.getTime() - a.startsAt.getTime()) / 60_000)];
    });
    const fromMinute = date < today.date ? 24 * 60 : date === today.date ? today.minutes : 0;
    result.push({ date, hours, appointments, gaps: freeGaps(hours, busy, fromMinute) });
  }
  return result;
}

/** Profile tab: photo, name, phone, branch and weekly working hours. */
export async function profile(db: Db, storage: FileStorage, actor: StaffRow) {
  const row = await repo.findStaff(db, actor.id);
  if (!row) throw notFound('Ажилтан олдсонгүй. Дахин нэвтэрнэ үү.');
  const branch = await repo.findDoctorBranch(db, row.branchId);
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    photoUrl: photoUrl(storage, row.photoPath),
    branchName: branch?.name ?? null,
    qualifications: row.qualifications,
    experienceYears: row.experienceYears,
    // Empty: the doctor works the branch hours.
    workHours: Object.keys(row.workHours).length ? row.workHours : (branch?.openingHours ?? {}),
  };
}
