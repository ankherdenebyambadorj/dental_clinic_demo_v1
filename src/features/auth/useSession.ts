import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, errorMessage } from '../../lib/api';
import { getAuthClient, type AuthClient } from './authClient';

export type Me =
  | { kind: 'staff'; staff: { id: string; email: string; fullName: string; role: 'admin' | 'reception' | 'doctor' } }
  | {
      kind: 'patient';
      status: 'pending' | 'linked' | 'rejected';
      account: { phone: string; fullName: string };
      patient: { id: string; fullName: string } | null;
    }
  | { kind: 'none'; email: string };

export type Session =
  | { state: 'loading' }
  | { state: 'signed_out'; auth: AuthClient }
  | { state: 'signed_in'; auth: AuthClient; token: string; me: Me; refresh: () => void }
  | { state: 'error'; message: string; code: string; retry: () => void };

export function useSession(): Session {
  const [session, setSession] = useState<Session>({ state: 'loading' });
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let alive = true;
    let unsubscribe = () => {};
    (async () => {
      try {
        const auth = await getAuthClient();
        unsubscribe = auth.onChange(refresh);
        // Storage can be blocked (for example inside a frame): treat that as signed out.
        const token = await auth.getToken().catch(() => null);
        if (!token) return alive && setSession({ state: 'signed_out', auth });
        const me = await api<Me>('/me', { token });
        if (alive) setSession({ state: 'signed_in', auth, token, me, refresh });
      } catch (err) {
        if (!alive) return;
        if (err instanceof ApiError && err.status === 401) {
          const auth = await getAuthClient();
          await auth.signOut().catch(() => undefined);
          return alive && setSession({ state: 'signed_out', auth });
        }
        const code = err instanceof ApiError ? `${err.code}/${err.status}` : 'client';
        setSession({ state: 'error', message: errorMessage(err), code, retry: refresh });
      }
    })();
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [version, refresh]);

  return session;
}
