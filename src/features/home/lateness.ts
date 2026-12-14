import type { AppointmentStatus } from '../../lib/types';

export type Lateness = { kind: 'late' | 'waiting'; minutes: number } | null;

/** Not yet arrived after the start time: late (red). Arrived: minutes waited since arrival. */
export function lateness(
  a: { status: AppointmentStatus; startsAt: string; arrivedAt: string | null },
  now: Date,
): Lateness {
  const since = (iso: string) => Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (a.status === 'requested' || a.status === 'confirmed') {
    const minutes = since(a.startsAt);
    return minutes > 0 ? { kind: 'late', minutes } : null;
  }
  if (a.status === 'arrived' && a.arrivedAt) return { kind: 'waiting', minutes: Math.max(0, since(a.arrivedAt)) };
  return null;
}
