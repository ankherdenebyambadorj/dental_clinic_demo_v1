import { createContext, useContext } from 'react';
import type { Clinic } from '../clinic/useClinic';
import type { Branch, DirectoryStaff, Room, Service, StaffMe } from '../../lib/types';

export type SectionId = 'home' | 'booking' | 'treatment' | 'patients' | 'payments' | 'profile';

/** Who is signed in plus the lists most screens need. */
export interface StaffCtx {
  me: StaffMe;
  token: string;
  clinic: Clinic;
  reloadClinic: (fresh?: Partial<Clinic>) => void;
  refreshMe: () => void;
  rooms: Room[];
  branches: Branch[];
  services: Service[];
  staff: DirectoryStaff[];
  reloadLists: () => void;
  refreshBadges: () => void;
  go: (section: SectionId, tab?: string, detail?: string) => void;
}

export const StaffContext = createContext<StaffCtx | null>(null);

export function useStaff(): StaffCtx {
  const ctx = useContext(StaffContext);
  if (!ctx) throw new Error('StaffContext missing');
  return ctx;
}
