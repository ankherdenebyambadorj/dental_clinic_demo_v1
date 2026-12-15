import { useEffect, useState } from 'react';
import { api } from '../../lib/api';

/** Whether the clinic offers the 6-digit code sign-in (no Google). */
export function useCodeSignIn(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    api<{ codeSignIn?: boolean }>('/public/auth-config').then(
      (c) => alive && setOn(c.codeSignIn === true),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, []);
  return on;
}
