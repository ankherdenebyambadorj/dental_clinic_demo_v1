/** Attendance geofence: pure maths, no I/O. Coordinates only pass through here and are never stored. */

export type Fix = { latitude: number; longitude: number; accuracy: number };
export type ClockPoint = { branchId: string; latitude: number; longitude: number; radiusM: number };

const EARTH_RADIUS_M = 6_371_000;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle (haversine) distance in metres. */
export function distanceM(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The branch whose radius holds the fix, nearest first; null when the fix is outside every branch. */
export function branchAt(fix: Fix, points: ClockPoint[]): string | null {
  let best: { branchId: string; d: number } | null = null;
  for (const p of points) {
    const d = distanceM(fix, p);
    if (d <= p.radiusM && (!best || d < best.d)) best = { branchId: p.branchId, d };
  }
  return best?.branchId ?? null;
}
