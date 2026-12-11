import type { AppointmentStatus, DoctorAppointment, Gap, PatientItem } from './types';

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  requested: 'Хүсэлт',
  confirmed: 'Баталгаажсан',
  arrived: 'Ирсэн',
  in_treatment: 'Үзлэгт',
  done: 'Дууссан',
  cancelled: 'Цуцалсан',
};

const OPEN: AppointmentStatus[] = ['requested', 'confirmed', 'arrived', 'in_treatment'];

/**
 * The patient to see next: the one in treatment, else the earliest who has arrived,
 * else the earliest upcoming appointment that has not ended.
 */
export function nextPatient(appointments: DoctorAppointment[], now: Date): DoctorAppointment | null {
  const open = appointments.filter((a) => OPEN.includes(a.status)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return (
    open.find((a) => a.status === 'in_treatment') ??
    open.find((a) => a.status === 'arrived') ??
    open.find((a) => new Date(a.endsAt) > now) ??
    null
  );
}

export type DayItem =
  { kind: 'appointment'; at: string; appointment: DoctorAppointment } | { kind: 'gap'; at: string; gap: Gap };

/** Appointments and free gaps of one day in time order (times as clinic-local "HH:MM"). */
export function dayTimeline(
  appointments: DoctorAppointment[],
  gaps: Gap[],
  timeOf: (iso: string) => string,
): DayItem[] {
  const items: DayItem[] = [
    ...appointments.map((a) => ({ kind: 'appointment' as const, at: timeOf(a.startsAt), appointment: a })),
    ...gaps.map((g) => ({ kind: 'gap' as const, at: g.start, gap: g })),
  ];
  return items.sort((a, b) => a.at.localeCompare(b.at) || (a.kind === 'gap' ? 1 : -1));
}

/** Search by any part of the name or phone, ignoring letter case. */
export function filterPatients(patients: PatientItem[], query: string): PatientItem[] {
  const q = query.trim().toLocaleLowerCase('mn');
  if (!q) return patients;
  return patients.filter((p) => p.fullName.toLocaleLowerCase('mn').includes(q) || p.phone.includes(q));
}

/** "1ц 30мин", "45мин" */
export function minutesLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h}ц` : '', m ? `${m}мин` : ''].filter(Boolean).join(' ') || '0мин';
}
