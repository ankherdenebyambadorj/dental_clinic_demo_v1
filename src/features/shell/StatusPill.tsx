import { STATUS_LABELS, type AppointmentStatus } from '../../lib/types';

const TONE: Record<AppointmentStatus, string> = {
  requested: 'pill-warn',
  confirmed: 'pill-info',
  arrived: '',
  in_treatment: 'pill-ink',
  done: 'pill-ok',
  cancelled: 'pill-bad',
};

/** Appointment status as a coloured pill, the same on every screen. Apps may pass their own wording. */
export function StatusPill({
  status,
  labels = STATUS_LABELS,
}: {
  status: AppointmentStatus;
  labels?: Record<AppointmentStatus, string>;
}) {
  return <span className={`pill ${TONE[status]}`}>{labels[status]}</span>;
}
