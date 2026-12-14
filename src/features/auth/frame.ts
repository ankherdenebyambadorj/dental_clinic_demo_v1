import { areaOf, type Area } from '../../lib/area';

/** Google refuses to sign in inside a frame. */
export function isInFrame(win: { self: unknown; top: unknown } = window): boolean {
  try {
    return win.self !== win.top;
  } catch {
    return true; // cross-origin parent
  }
}

const HOME_OF: Partial<Record<Area, string>> = { patient: '/app', doctor: '/doctor', staff: '/staff' };

/**
 * Where Google sends the user back: the current origin (never a fixed host) and the start
 * of the signed-in area, so the Supabase redirect list needs only /staff, /app and /doctor.
 */
export function redirectUrl(loc: Pick<Location, 'origin' | 'pathname'> = window.location): string {
  return `${loc.origin}${HOME_OF[areaOf(loc.pathname)] ?? '/staff'}`;
}
