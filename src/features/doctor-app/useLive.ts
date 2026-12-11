import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { useDoctor } from './context';

/** A live read for one record screen (never saved offline), with reload after a change. */
export function useLive<T>(path: string) {
  const { read } = useDoctor();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    read<T>(path)
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
      })
      .catch((err: unknown) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [path, read, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, error, reload };
}
