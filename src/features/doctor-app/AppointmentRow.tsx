import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { time } from '../../lib/format';
import { STATUS_LABELS } from './schedule';
import type { DoctorAppointment } from './types';
import { StatusPill } from '../shell/StatusPill';

/** One line of a day list: time, patient, service and status, with optional actions under it. */
export function AppointmentRow({
  appointment: a,
  onOpen,
  children,
}: {
  appointment: DoctorAppointment;
  onOpen: () => void;
  children?: ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={`flex w-full items-center gap-3 rounded-2xl bg-white/40 px-3 py-2 text-left hover:bg-white/50 ${a.status === 'done' ? 'opacity-70' : ''}`}
      >
        <span className="w-12 shrink-0 font-extrabold tabular-nums">{time(a.startsAt)}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 truncate font-bold">
            {a.patientName}
            {a.allergy.trim() && <TriangleAlert aria-label="Харшилтай" className="h-4 w-4 shrink-0 text-bad-fg" />}
          </span>
          <span className="block truncate text-xs text-ink-2">
            {a.serviceName} · {a.roomName}
          </span>
        </span>
        <StatusPill status={a.status} labels={STATUS_LABELS} />
      </button>
      {children}
    </li>
  );
}
