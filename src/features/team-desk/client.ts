import { useCallback, useEffect, useState } from 'react';
import { sameOrNew, useLiveTick } from '../../lib/live';
import { api, errorMessage } from '../../lib/api';

/** How a team screen talks to the API; the staff web and the doctor app pass their own. */
export interface TeamClient {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body: unknown): Promise<T>;
}

export function tokenClient(token: string): TeamClient {
  return {
    get: (path) => api(path, { token }),
    post: (path, body) => api(path, { token, body }),
  };
}

/** GET on mount and on reload(). A non-JSON answer (the screen tests' fake API) reads as no data. */
export function useTeamData<T>(client: TeamClient, path: string | null, valid: (d: T) => boolean) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  // Changes made on other screens load again too (lib/live).
  const live = useLiveTick();
  useEffect(() => {
    if (path === null) return;
    let alive = true;
    client
      .get<T>(path)
      .then((d) => {
        if (!alive) return;
        const fresh = d !== null && typeof d === 'object' && valid(d) ? d : null;
        setData((old) => (fresh === null ? null : sameOrNew(old, fresh)));
        setError(null);
      })
      .catch((err: unknown) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
    // `client` and `valid` are created per render by callers; the path and version decide a refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, version, live]);
  return { data, error, reload };
}

/** Runs one change, shows its Mongolian error and reloads on success. */
export function useAction(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (job: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await job();
      onDone();
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}

export const minutesText = (m: number) => `${Math.floor(m / 60)} цаг ${m % 60} мин`;
