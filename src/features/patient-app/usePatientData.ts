import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../../lib/api';
import type { Clinic } from '../clinic/useClinic';
import { createSnapshotStore } from '../pwa/snapshot';
import { isNetworkError, OFFLINE_MESSAGE, useOnline } from '../pwa/useOnline';
import { formatDateTime } from './format';
import type { Appointment, Invoice, LinkedPatient, PatientData, Rules, Treatment } from './types';

export interface OfflineCopy {
  clinic: Clinic;
  data: PatientData;
}

export const patientSnapshot = createSnapshotStore<OfflineCopy>('app');

export async function fetchPatientData(token: string, patient: LinkedPatient): Promise<PatientData> {
  const get = <T>(path: string) => api<T>(path, { token });
  const [a, i, treatment, rules, prefs] = await Promise.all([
    get<{ appointments: Appointment[] }>('/me/appointments'),
    get<{ invoices: Invoice[] }>('/me/invoices'),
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
  };
}

export type DataState =
  | { kind: 'loading' }
  | { kind: 'ready'; data: PatientData; savedAt: string | null }
  | { kind: 'error'; message: string };

/**
 * Loads the patient's data online and saves a copy for offline use.
 * With no network it falls back to the saved copy (read-only) and reloads when back online.
 */
export function usePatientData(token: string | null, patient: LinkedPatient | null, clinic: Clinic) {
  const online = useOnline();
  const [state, setState] = useState<DataState>(() => fromCopy(patient?.id ?? null) ?? { kind: 'loading' });

  const load = useCallback(async () => {
    if (!token || !patient) return;
    try {
      const data = await fetchPatientData(token, patient);
      patientSnapshot.save(patient.id, { clinic, data });
      setState({ kind: 'ready', data, savedAt: null });
    } catch (err) {
      const copy = isNetworkError(err) ? fromCopy(patient.id) : null;
      if (copy) return setState(copy);
      setState({ kind: 'error', message: err instanceof ApiError ? err.message : OFFLINE_MESSAGE });
    }
  }, [token, patient, clinic]);

  useEffect(() => {
    // Fetches on mount and when the network comes back; state is only set after the request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (online) void load();
  }, [online, load]);

  const update = useCallback((patch: Partial<PatientData>) => {
    setState((s) => (s.kind === 'ready' ? { ...s, data: { ...s.data, ...patch } } : s));
  }, []);

  return useMemo(() => ({ state, online, reload: load, update }), [state, online, load, update]);
}

/** The saved copy, only for the same patient. */
export function fromCopy(patientId: string | null): DataState | null {
  const copy = patientSnapshot.load();
  if (!copy || (patientId && copy.owner !== patientId)) return null;
  return { kind: 'ready', data: copy.value.data, savedAt: formatDateTime(copy.savedAt) };
}
