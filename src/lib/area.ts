export type Area = 'site' | 'booking' | 'patient' | 'doctor' | 'staff' | 'tv';

/**
 * Which app a path opens: /book booking, /app patient, /doctor doctor, /staff staff,
 * /tv/<token> the waiting room screen, everything else the website.
 */
export function areaOf(path: string): Area {
  const under = (base: string) => path === base || path.startsWith(`${base}/`);
  if (under('/book')) return 'booking';
  if (under('/app')) return 'patient';
  if (under('/doctor')) return 'doctor';
  if (under('/staff')) return 'staff';
  if (path.startsWith('/tv/') && path.length > 4) return 'tv';
  return 'site';
}

/** The staff web used to live at "/#section". Old bookmarks with a section go to /staff. */
export function legacyStaffUrl(path: string, hash: string): string | null {
  if (path !== '/' || hash.length < 2) return null;
  return `/staff${hash}`;
}

/** The token of a /tv/<token> path. */
export function tvToken(path: string): string {
  return decodeURIComponent(path.slice('/tv/'.length).split('/')[0] ?? '');
}
