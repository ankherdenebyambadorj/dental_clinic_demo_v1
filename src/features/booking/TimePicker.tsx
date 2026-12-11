import { useApi } from '../../lib/useApi';
import { ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';

export type SlotReason = 'past' | 'no_fit' | 'doctor_busy' | 'overlap' | 'no_room' | 'day_off';
export type Slot = { startsAt: string; time: string; ok: boolean; reason: SlotReason | null };

export const REASON_LABELS: Record<SlotReason, string> = {
  past: 'Өнгөрсөн',
  no_fit: 'Багтахгүй',
  doctor_busy: 'Эмч завгүй',
  overlap: 'Давхцана',
  no_room: 'Өрөөгүй',
  day_off: 'Эмч завгүй',
};

/** Times of one day; a disabled time shows why it cannot be picked. */
export function TimePicker(props: {
  date: string;
  doctorId: string;
  serviceId: string;
  patientId?: string;
  exceptAppointmentId?: string;
  value: string | null;
  onPick: (slot: Slot) => void;
}) {
  const { token } = useStaff();
  const q = new URLSearchParams({ date: props.date, doctorId: props.doctorId, serviceId: props.serviceId });
  if (props.patientId) q.set('patientId', props.patientId);
  if (props.exceptAppointmentId) q.set('exceptAppointmentId', props.exceptAppointmentId);
  const data = useApi<{ closed: boolean; slots: Slot[] }>(`/appointments/availability?${q}`, token);

  if (data.error) return <ErrorText>{data.error}</ErrorText>;
  if (data.loading && !data.data) return <p className="text-sm">Ачаалж байна…</p>;
  if (data.data?.closed) return <p className="text-sm">Энэ өдөр салбар амарна. Өөр өдөр сонгоно уу.</p>;
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" data-testid="time-grid">
      {data.data?.slots.map((s) => (
        <button
          key={s.startsAt}
          type="button"
          disabled={!s.ok}
          aria-pressed={props.value === s.startsAt}
          title={s.reason ? REASON_LABELS[s.reason] : undefined}
          onClick={() => props.onPick(s)}
          className={`rounded-xl px-2 py-1.5 text-sm transition ${
            props.value === s.startsAt
              ? 'bg-white text-slate-800'
              : s.ok
                ? 'bg-white/20 hover:bg-white/35'
                : 'cursor-not-allowed bg-white/5 text-white/50'
          }`}
        >
          <span className="block font-medium tabular-nums">{s.time}</span>
          {s.reason && <span className="block text-[10px]">{REASON_LABELS[s.reason]}</span>}
        </button>
      ))}
    </div>
  );
}
