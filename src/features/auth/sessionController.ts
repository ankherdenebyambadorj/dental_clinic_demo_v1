import { ApiError, errorMessage } from '../../lib/api';
import type { StaffMe } from '../../lib/types';
import type { AuthClient } from './authClient';

export type Me =
  | { kind: 'staff'; staff: StaffMe }
  | {
      kind: 'patient';
      status: 'pending' | 'linked' | 'rejected';
      account: { phone: string; fullName: string };
      patient: { id: string; fullName: string; phone: string } | null;
    }
  | { kind: 'none'; email: string; anonymous?: boolean };

export type Session =
  | { state: 'loading' }
  | { state: 'signed_out'; auth: AuthClient }
  | { state: 'signed_in'; auth: AuthClient; token: string; me: Me; refresh: () => void }
  | { state: 'error'; message: string; code: string; retry: () => void };

export const SESSION_TIMEOUT_MESSAGE =
  'Сервер удаан хариулж байна. Түр хүлээгээд "Дахин оролдох" товчийг дарна уу. Давтагдвал админдаа хандана уу.';

/** Each step (sign-in client, stored session, /api/me) gets this long. The server answers within 30 s. */
export const DEFAULT_SESSION_TIMEOUT_MS = 20_000;

export interface SessionDeps {
  getAuth: () => Promise<AuthClient>;
  fetchMe: (token: string, signal: AbortSignal) => Promise<Me>;
  timeoutMs?: number;
}

export interface SessionController {
  get(): Session;
  subscribe(listener: () => void): () => void;
  start(): void;
  stop(): void;
}

const timeoutError = () => new ApiError(0, 'timeout', SESSION_TIMEOUT_MESSAGE);

/**
 * Loads who is signed in, once, and follows sign-in changes.
 *
 * supabase-js answers every onAuthStateChange subscription with INITIAL_SESSION and awaits the
 * listener inside its lock. So the listener here only schedules work (never calls supabase itself),
 * subscribes once, and ignores events whose token did not change. Every step has a timeout.
 */
export function createSessionController(deps: SessionDeps): SessionController {
  const timeoutMs = deps.timeoutMs ?? DEFAULT_SESSION_TIMEOUT_MS;
  const listeners = new Set<() => void>();
  let session: Session = { state: 'loading' };
  let auth: AuthClient | null = null;
  let unsubscribeAuth: (() => void) | null = null;
  let generation = 0;
  let loadedToken: string | null | undefined;
  let inFlight: AbortController | null = null;
  let stopped = false;

  const set = (next: Session) => {
    session = next;
    listeners.forEach((l) => l());
  };

  const reload = () => void load({ force: true });

  async function load({ force }: { force: boolean }): Promise<void> {
    if (!force && inFlight) return; // the running load reads the newest token anyway
    const gen = ++generation;
    inFlight?.abort(timeoutError());
    const abort = new AbortController();
    inFlight = abort;
    const timer = setTimeout(() => abort.abort(timeoutError()), timeoutMs);
    const current = () => gen === generation && !stopped;
    try {
      const client = auth ?? (await race(deps.getAuth(), abort.signal));
      if (!current()) return;
      if (!auth) {
        auth = client;
        unsubscribeAuth = client.onChange(onAuthEvent);
      }
      const token = await race(
        client.getToken().catch(() => null), // blocked storage (for example inside a frame) = signed out
        abort.signal,
      );
      if (!current()) return;
      if (!force && token === loadedToken) return; // INITIAL_SESSION or a repeated event
      loadedToken = token;
      if (!token) return set({ state: 'signed_out', auth: client });
      if (session.state === 'signed_in' && !force) {
        return set({ ...session, token }); // token refreshed: same person, no new /api/me
      }
      const me = await race(deps.fetchMe(token, abort.signal), abort.signal);
      if (current()) set({ state: 'signed_in', auth: client, token, me, refresh: reload });
    } catch (err) {
      if (!current()) return;
      loadedToken = undefined;
      if (err instanceof ApiError && err.status === 401 && auth) {
        const client = auth;
        set({ state: 'signed_out', auth: client });
        void client.signOut().catch(() => undefined);
        return;
      }
      const code = err instanceof ApiError ? `${err.code}/${err.status}` : 'client';
      set({ state: 'error', message: errorMessage(err), code, retry });
    } finally {
      clearTimeout(timer);
      if (inFlight === abort) inFlight = null;
    }
  }

  function retry() {
    set({ state: 'loading' });
    void load({ force: true });
  }

  /** Called from inside supabase-js: do nothing here but schedule the work for later. */
  function onAuthEvent() {
    setTimeout(() => {
      if (!stopped && session.state !== 'loading') void load({ force: false });
    }, 0);
  }

  return {
    get: () => session,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start() {
      stopped = false;
      void load({ force: true });
    },
    stop() {
      stopped = true;
      inFlight?.abort(timeoutError());
      unsubscribeAuth?.();
      unsubscribeAuth = null;
      auth = null;
    },
  };
}

/** Rejects with the signal's reason when it aborts, even if the promise never settles. */
function race<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (v) => {
        signal.removeEventListener('abort', onAbort);
        resolve(v);
      },
      (e: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(e);
      },
    );
  });
}
