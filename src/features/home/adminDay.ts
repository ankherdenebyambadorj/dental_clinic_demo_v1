import type { DayAppointment } from '../../lib/types';

const byStart = (a: DayAppointment, b: DayAppointment) =>
  (a.visitStartedAt ?? '').localeCompare(b.visitStartedAt ?? '');

/** Today's visits that have started: who saw whom, when and in which room. */
export function seenToday(appts: DayAppointment[]): DayAppointment[] {
  return appts.filter((a) => a.visitStartedAt).sort(byStart);
}

/** Visits going on right now: started and not finished. */
export function rightNow(appts: DayAppointment[]): DayAppointment[] {
  return appts.filter((a) => a.status === 'in_treatment' && a.visitStartedAt && !a.visitFinishedAt).sort(byStart);
}

/** "101" -> "101 өрөө"; a name that already says өрөө is kept as is. */
export const roomLabel = (name: string) => (/өрөө$/i.test(name.trim()) ? name : `${name} өрөө`);
