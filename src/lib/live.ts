import { useEffect, useSyncExternalStore } from 'react';

/**
 * Live updates on the staff screens (/staff and /doctor). The server sends a short event after any
 * change made by anyone (GET /api/live, server-sent events); every open list then loads again. The
 * stream is read with fetch so the sign-in token goes in a header. Lost connections are opened again
 * with a growing pause. Coming back to the tab loads everything again when the stream was down or
 * changes came while the tab was hidden; while the stream is open, the lists are already current.
 */
let tick = 0;
const listeners = new Set<() => void>();
let pending: ReturnType<typeof setTimeout> | null = null;
let lastBump = 0;
/** A change arrived while the tab was hidden. */
let missed = false;
/** A busy clinic writes often: every open screen loads again at most this often. */
const MIN_GAP_MS = 1_500;

function bump(): void {
  // A hidden tab loads once when it is shown again (see useLiveUpdates).
  if (typeof document !== 'undefined' && document.hidden) {
    missed = true;
    return;
  }
  missed = false;
  lastBump = Date.now();
  tick += 1;
  for (const l of listeners) l();
}

/** Several changes in a row load once: shortly after the first, then at most every MIN_GAP_MS. */
function bumpSoon(): void {
  if (pending) return;
  const wait = Math.max(250, lastBump + MIN_GAP_MS - Date.now());
  pending = setTimeout(() => {
    pending = null;
    bump();
  }, wait);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A number that grows after every change elsewhere; 0 where live updates are off (the website). */
export function useLiveTick(): number {
  return useSyncExternalStore(subscribe, () => tick);
}

const MIN_PAUSE = 1_000;
const MAX_PAUSE = 30_000;

/** Reads one stream until it ends; calls onChange for every change event. */
async function readStream(token: string, signal: AbortSignal, onOpen: () => void): Promise<void> {
  const res = await fetch('/api/live', { headers: { Authorization: `Bearer ${token}` }, signal });
  // Anything but an event stream (an old server, a proxy page) counts as a failed connection, so it
  // is tried again later with a longer pause and never triggers a reload.
  const stream = res.headers.get('content-type')?.startsWith('text/event-stream');
  if (!res.ok || !res.body || !stream) throw new Error(`live ${res.status}`);
  onOpen();
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    let end = buffer.indexOf('\n\n');
    while (end >= 0) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (block.split('\n').includes('event: change')) bumpSoon();
      end = buffer.indexOf('\n\n');
    }
  }
}

/** Keeps the stream open while a staff screen is shown. Call once, near the top of the app. */
export function useLiveUpdates(token: string | null): void {
  useEffect(() => {
    if (!token) return;
    const abort = new AbortController();
    let pause = MIN_PAUSE;
    let first = true;
    let connected = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      readStream(token, abort.signal, () => {
        connected = true;
        pause = MIN_PAUSE;
        // After a drop or a failed start, changes may have been missed: load once on connecting.
        if (!first) bumpSoon();
      })
        .catch(() => undefined)
        .finally(() => {
          connected = false;
          first = false;
          if (abort.signal.aborted) return;
          timer = setTimeout(connect, pause);
          pause = Math.min(pause * 2, MAX_PAUSE);
        });
    };
    connect();

    const onVisible = () => {
      if (document.visibilityState === 'visible' && (missed || !connected)) bumpSoon();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      abort.abort();
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [token]);
}

/** A live reload keeps the old object when nothing changed, so screens built from it do not reset. */
export function sameOrNew<T>(old: T | null, fresh: T): T {
  return old !== null && JSON.stringify(old) === JSON.stringify(fresh) ? old : fresh;
}
