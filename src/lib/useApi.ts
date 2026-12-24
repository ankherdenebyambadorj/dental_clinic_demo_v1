import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from './api';
import { sameOrNew, useLiveTick } from './live';

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/**
 * GET on mount and whenever `path` changes; `null` path skips the call. The last data stays while
 * reloading. On staff screens it also loads again, quietly, after a change made elsewhere (lib/live).
 */
export function useApi<T>(path: string | null, token: string): Loaded<T> {
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const key = path === null ? null : `${path}#${version}`;
  const [state, setState] = useState<{ key: string | null; data: T | null; error: string | null }>({
    key: null,
    data: null,
    error: null,
  });

  useEffect(() => {
    if (path === null) return;
    let alive = true;
    api<T>(path, { token })
      .then((data) => alive && setState({ key, data, error: null }))
      .catch((err: unknown) => alive && setState({ key, data: null, error: errorMessage(err) }));
    return () => {
      alive = false;
    };
  }, [path, token, key]);

  // A live update: the same key, so no loading state; a failed quiet load keeps what is shown.
  const live = useLiveTick();
  useEffect(() => {
    if (path === null || live === 0) return;
    let alive = true;
    api<T>(path, { token })
      .then(
        (data) => alive && setState((s) => (s.key === key ? { key, data: sameOrNew(s.data, data), error: null } : s)),
      )
      .catch(() => undefined);
    return () => {
      alive = false;
    };
    // Only a new tick starts this; path and key changes are loaded by the effect above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  return { data: state.data, error: state.error, loading: key !== null && state.key !== key, reload };
}
