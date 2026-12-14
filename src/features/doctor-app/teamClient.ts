import { useMemo } from 'react';
import type { TeamClient } from '../team-desk/client';
import { useDoctor } from './context';

/** Team screens in the doctor app: live reads, and changes that are refused while offline. */
export function useDoctorClient(): TeamClient {
  const { read, change } = useDoctor();
  return useMemo(() => ({ get: read, post: (path, body) => change(path, body) }), [read, change]);
}
