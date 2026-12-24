import { useEffect, useSyncExternalStore } from 'react';

/**
 * Live updates on the staff screens (/staff and /doctor). The server sends a short event after any
 * change made by anyone (GET /api/live, server-sent events); every open list then loads again. The
 * stream is read with fetch so the sign-in token goes in a header. Lost connections are opened again
 * with a growing pause, and coming back to the tab loads everything again as a fallback.
 */
let tick = 0;
const listeners = new Set<() => void>();
let pending: ReturnType<typeof setTimeout> | null = null;

function bump(): void {
  tick += 1;
  for (const l of listeners) l();
}

/** Several changes in a row load once. */
function bumpSoon(): void {
  if (pending) return;
  pending = setTimeout(() => {
    pending = null;
    bump();
  }, 250);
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
  if (!res.ok || !res.body) throw new Error(`live ${res.status}`);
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
    let timer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      readStream(token, abort.signal, () => {
        pause = MIN_PAUSE;
        // After a drop or a failed start, changes may have been missed: load once on connecting.
        if (!first) bumpSoon();
      })
        .catch(() => undefined)
        .finally(() => {
          first = false;
          if (abort.signal.aborted) return;
          timer = setTimeout(connect, pause);
          pause = Math.min(pause * 2, MAX_PAUSE);
        });
    };
    connect();

    const onVisible = () => {
      if (document.visibilityState === 'visible') bumpSoon();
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
