import { TriangleAlert } from 'lucide-react';
import { time } from '../../lib/format';
import { STATUS_LABELS } from './schedule';
import type { DoctorAppointment } from './types';

/** One line of a day list: time, patient, service and status. */
export function AppointmentRow({ appointment: a, onOpen }: { appointment: DoctorAppointment; onOpen: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={`flex w-full items-center gap-3 rounded-2xl bg-white/10 px-3 py-2 text-left hover:bg-white/20 ${a.status === 'done' ? 'opacity-70' : ''}`}
      >
        <span className="w-12 shrink-0 font-semibold tabular-nums">{time(a.startsAt)}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 truncate font-medium">
            {a.patientName}
            {a.allergy.trim() && <TriangleAlert aria-label="Харшилтай" className="h-4 w-4 shrink-0 text-rose-200" />}
          </span>
          <span className="block truncate text-xs text-white/80">
            {a.serviceName} · {a.roomName}
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-xs">{STATUS_LABELS[a.status]}</span>
      </button>
    </li>
  );
}
