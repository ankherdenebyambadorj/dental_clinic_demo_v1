import { createContext, useContext } from 'react';
import type { Clinic } from '../clinic/useClinic';
import type { DoctorData } from './types';

export interface DoctorCtx {
  clinic: Clinic;
  data: DoctorData;
  /** False while offline or showing the saved copy: every change is blocked. */
  canChange: boolean;
  savedAt: string | null;
  reload(): Promise<void>;
  /** Live read, never saved for offline use (visits, tooth chart, files). */
  read<T>(path: string): Promise<T>;
  /** A change (POST/PATCH/PUT). Refused while offline. */
  change<T>(path: string, body: unknown, method?: 'POST' | 'PATCH' | 'PUT'): Promise<T>;
  /** Downloads a rendered file (a PDF). Refused while offline. */
  download(path: string, fileName: string): Promise<void>;
  /** Sends one file as multipart field "file". Refused while offline. */
  upload<T>(path: string, file: File): Promise<T>;
  /** Opens a patient's record in the Өвчтөн tab. */
  openPatient(patientId: string): void;
  offlineCopyEnabled: boolean;
  setOfflineCopyEnabled(on: boolean): void;
  signOut(): void;
}

export const DoctorContext = createContext<DoctorCtx | null>(null);

export function useDoctor(): DoctorCtx {
  const ctx = useContext(DoctorContext);
  if (!ctx) throw new Error('useDoctor outside DoctorContext');
  return ctx;
}
