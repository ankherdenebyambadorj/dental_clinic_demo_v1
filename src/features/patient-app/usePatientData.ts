import { useCallback } from 'react';
import { api } from '../../lib/api';
import type { Clinic } from '../clinic/useClinic';
import { useOfflineData, type OfflineCopy } from '../mobile/useOfflineData';
import { createSnapshotStore } from '../pwa/snapshot';
import type { Appointment, Invoice, LinkedPatient, PatientData, Rules, Treatment } from './types';

export const patientSnapshot = createSnapshotStore<OfflineCopy<PatientData>>('app');

export async function fetchPatientData(token: string, patient: LinkedPatient): Promise<PatientData> {
  const get = <T>(path: string) => api<T>(path, { token });
  const [a, i, treatment, rules, prefs] = await Promise.all([
    get<{ appointments: Appointment[] }>('/me/appointments'),
    get<{ invoices: Invoice[]; qpayEnabled?: boolean }>('/me/invoices'),
    get<Treatment>('/me/treatment'),
    get<Rules>('/me/rules'),
    get<{ remindersEnabled: boolean }>('/me/preferences'),
  ]);
  return {
    patient,
    appointments: a.appointments,
    invoices: i.invoices,
    treatment,
    rules,
    remindersEnabled: prefs.remindersEnabled,
    qpayEnabled: i.qpayEnabled === true,
  };
}

/** The patient's data, online or from the saved copy (shared offline logic in ../mobile). */
export function usePatientData(token: string | null, patient: LinkedPatient | null, clinic: Clinic) {
  const fetch = useCallback((t: string) => fetchPatientData(t, patient as LinkedPatient), [patient]);
  return useOfflineData({ store: patientSnapshot, token, owner: patient?.id ?? null, clinic, fetch });
}
