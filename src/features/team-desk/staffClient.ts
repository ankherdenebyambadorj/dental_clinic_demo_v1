import { useMemo } from 'react';
import { useStaff } from '../staff/context';
import { tokenClient, type TeamClient } from './client';

/** The team client of the signed-in staff web user. */
export function useStaffClient(): TeamClient {
  const { token } = useStaff();
  return useMemo(() => tokenClient(token), [token]);
}
