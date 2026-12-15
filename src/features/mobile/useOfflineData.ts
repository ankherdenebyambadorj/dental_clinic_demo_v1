import { useCallback, useEffect, useMemo, useState } from 'react';
import { latestOnly } from './latest';
import { ApiError } from '../../lib/api';
import type { Clinic } from '../clinic/useClinic';
import { dateTime } from '../../lib/format';
import type { SnapshotStore } from '../pwa/snapshot';
import { isNetworkError, OFFLINE_MESSAGE, useOnline } from '../pwa/useOnline';

/** What an area saves for the read-only offline view: JSON only, never files. */
export interface OfflineCopy<T> {
  clinic: Clinic;
  data: T;
}

export type DataState<T> =
  { kind: 'loading' } | { kind: 'ready'; data: T; savedAt: string | null } | { kind: 'error'; message: string };

/** The saved copy, only for the same owner (patient or doctor). */
export function savedState<T>(store: SnapshotStore<OfflineCopy<T>>, owner: string | null): DataState<T> | null {
  const copy = store.load();
  if (!copy || (owner && copy.owner !== owner)) return null;
  return { kind: 'ready', data: copy.value.data, savedAt: dateTime(copy.savedAt) };
}

const unreachable = (err: unknown) => isNetworkError(err) || (err instanceof ApiError && err.status === 0);

/**
 * Loads an area's data online and saves a copy for offline use. With no network it falls
 * back to the saved copy (read-only) and loads again when the network comes back.
 * Used by the patient app (/app) and the doctor app (/doctor).
 */
export function useOfflineData<T>(opts: {
  store: SnapshotStore<OfflineCopy<T>>;
  token: string | null;
  owner: string | null;
  clinic: Clinic;
  fetch: (token: string) => Promise<T>;
}) {
  const { store, token, owner, clinic, fetch } = opts;
  const online = useOnline();
  const [state, setState] = useState<DataState<T>>(() => savedState(store, owner) ?? { kind: 'loading' });
  // A reload (for example after a payment) must not be overwritten by an older load that finishes later.
  const [run] = useState(() => latestOnly<T>());

  const load = useCallback(async () => {
    if (!token || !owner) return;
    try {
      const result = await run(() => fetch(token));
      if (!result.latest) return;
      const data = result.value;
      store.save(owner, { clinic, data });
      setState({ kind: 'ready', data, savedAt: null });
    } catch (err) {
      const copy = unreachable(err) ? savedState(store, owner) : null;
      if (copy) return setState(copy);
      setState({ kind: 'error', message: err instanceof ApiError ? err.message : OFFLINE_MESSAGE });
    }
  }, [store, token, owner, clinic, fetch, run]);

  useEffect(() => {
    // Fetches on mount and when the network comes back; state is only set after the request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (online) void load();
  }, [online, load]);

  const update = useCallback((patch: Partial<T>) => {
    setState((s) => (s.kind === 'ready' ? { ...s, data: { ...s.data, ...patch } } : s));
  }, []);

  return useMemo(() => ({ state, online, reload: load, update }), [state, online, load, update]);
}
