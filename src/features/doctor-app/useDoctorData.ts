import { api } from '../../lib/api';
import { isoDay } from '../../lib/format';
import type { Clinic } from '../clinic/useClinic';
import { useOfflineData, type OfflineCopy } from '../mobile/useOfflineData';
import { createSnapshotStore } from '../pwa/snapshot';
import type { DoctorData, DoctorProfile, PatientItem, ScheduleDay } from './types';

export const doctorSnapshot = createSnapshotStore<OfflineCopy<DoctorData>>('doctor');

/** Two weeks from today: the Хуваарь tab shows this week and the next. */
export const SCHEDULE_DAYS = 14;

export async function fetchDoctorData(token: string): Promise<DoctorData> {
  const get = <T>(path: string) => api<T>(path, { token });
  const [schedule, me, list] = await Promise.all([
    get<{ days: ScheduleDay[] }>(`/doctor/schedule?from=${isoDay()}&days=${SCHEDULE_DAYS}`),
    get<{ profile: DoctorProfile }>('/doctor/profile'),
    get<{ patients: PatientItem[] }>('/patients'),
  ]);
  return {
    profile: me.profile,
    days: schedule.days,
    patients: list.patients.map(({ id, fullName, phone, birthDate, allergy }) => ({
      id,
      fullName,
      phone,
      birthDate,
      allergy,
    })),
  };
}

/** The doctor's day, schedule and own patients, online or from the saved copy. */
export function useDoctorData(token: string | null, doctorId: string, clinic: Clinic) {
  return useOfflineData({
    store: doctorSnapshot,
    token,
    owner: doctorId,
    clinic,
    fetch: fetchDoctorData,
  });
}
