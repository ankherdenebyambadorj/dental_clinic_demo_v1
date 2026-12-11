import { createContext, useContext } from 'react';
import type { Clinic } from '../clinic/useClinic';
import type { PatientData } from './types';

export interface PatientCtx {
  clinic: Clinic;
  data: PatientData;
  /** False while offline or showing the saved copy: every change is blocked. */
  canChange: boolean;
  /** When the saved copy was made, shown in the offline banner. */
  savedAt: string | null;
  reload(): Promise<void>;
  /** Live read that is never saved for offline use (files, free times). */
  read<T>(path: string): Promise<T>;
  /** A change (POST/PATCH). Refused while offline. */
  change<T>(path: string, body: unknown, method?: 'POST' | 'PATCH'): Promise<T>;
  /** Downloads a server-made file (PDF, ZIP) with the sign-in token. */
  download(path: string, fileName: string): Promise<void>;
  /** Patches the in-memory data after a change, so the screen updates at once. */
  update(patch: Partial<PatientData>): void;
  offlineCopyEnabled: boolean;
  setOfflineCopyEnabled(on: boolean): void;
  signOut(): void;
  email: string | null;
  pictureUrl: string | null;
}

export const PatientContext = createContext<PatientCtx | null>(null);

export function usePatient(): PatientCtx {
  const ctx = useContext(PatientContext);
  if (!ctx) throw new Error('usePatient outside PatientContext');
  return ctx;
}
