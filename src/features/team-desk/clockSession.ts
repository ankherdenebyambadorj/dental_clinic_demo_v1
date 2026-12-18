import { errorMessage } from '../../lib/api';
import type { TeamClient } from './client';
import { GeoError, readFix, type GeoSource } from './geo';

/** Set once the automatic clock-in was tried in this browser tab's session; sign-out clears it. */
const AUTO_KEY = 'clock.autoTried';

export interface FlagStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const sessionStore = (): FlagStore | undefined => (typeof sessionStorage === 'undefined' ? undefined : sessionStorage);

/** Location errors keep their own Mongolian text; API errors use the server's message. */
export const clockErrorText = (err: unknown) => (err instanceof GeoError ? err.message : errorMessage(err));

/** Clock in or out with the browser's location; the server decides whether it is at the clinic. */
export async function clockWithLocation(client: TeamClient, kind: 'in' | 'out', geo?: GeoSource) {
  const fix = await readFix(geo);
  return client.post(`/clock/${kind}`, fix);
}

/** True only for the first look after signing in, so a refresh does not ask again. */
export function takeAutoClockIn(store: FlagStore | undefined = sessionStore()): boolean {
  if (!store || store.getItem(AUTO_KEY)) return false;
  store.setItem(AUTO_KEY, '1');
  return true;
}

/**
 * Before signing out: an open shift is closed with the location, at the clinic only.
 * Returns null when nothing is left open, else the Mongolian reason it stays open.
 */
export async function clockOutBeforeSignOut(
  client: TeamClient,
  geo?: GeoSource,
  store: FlagStore | undefined = sessionStore(),
): Promise<string | null> {
  store?.removeItem(AUTO_KEY);
  try {
    const state = await client.get<{ open: unknown }>('/clock');
    if (!state || typeof state !== 'object' || !state.open) return null;
    await clockWithLocation(client, 'out', geo);
    return null;
  } catch (err) {
    return clockErrorText(err);
  }
}
