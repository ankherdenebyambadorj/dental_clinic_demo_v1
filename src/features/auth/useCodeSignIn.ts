import { useEffect, useState } from 'react';
import { api } from '../../lib/api';

/** How a patient without Google signs in to /app: SMS code to the phone, or reception's 6-digit code. */
export interface PatientSignInOptions {
  phoneSignIn: boolean;
  codeSignIn: boolean;
}

/** The sign-in options, or null until the server answers. A failed request offers neither. */
export function usePatientSignInOptions(): PatientSignInOptions | null {
  const [options, setOptions] = useState<PatientSignInOptions | null>(null);
  useEffect(() => {
    let alive = true;
    api<{ codeSignIn?: boolean; phoneSignIn?: boolean }>('/public/auth-config').then(
      (c) => alive && setOptions({ phoneSignIn: c.phoneSignIn === true, codeSignIn: c.codeSignIn === true }),
      () => alive && setOptions({ phoneSignIn: false, codeSignIn: false }),
    );
    return () => {
      alive = false;
    };
  }, []);
  return options;
}

/** Whether the clinic offers reception's 6-digit code sign-in. */
export function useCodeSignIn(): boolean {
  return usePatientSignInOptions()?.codeSignIn ?? false;
}
