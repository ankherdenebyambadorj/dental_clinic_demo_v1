import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from './api';

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/** GET on mount and whenever `path` changes; `null` path skips the call. The last data stays while reloading. */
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

  return { data: state.data, error: state.error, loading: key !== null && state.key !== key, reload };
}
