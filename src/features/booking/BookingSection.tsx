import { useEffect, useState } from 'react';
import { addDays, date, dayLabel, isoDay, time, weekdayShort } from '../../lib/format';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { STATUS_LABELS, type DayAppointment } from '../../lib/types';
import { Button, Card, Empty, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';
import { AppointmentDialog } from './AppointmentDialog';
import { BookingWizard, type WizardStart } from './BookingWizard';

const START_MIN = 8 * 60;
const END_MIN = 20 * 60;
const PX = 1.2;

const STATUS_COLORS: Record<DayAppointment['status'], string> = {
  requested: 'bg-amber-300/80 text-slate-900',
  confirmed: 'bg-white/85 text-slate-900',
  arrived: 'bg-emerald-300/90 text-slate-900',
  in_treatment: 'bg-indigo-400/90',
  done: 'bg-white/30',
  cancelled: 'bg-rose-400/40 line-through',
};

function minutesOf(iso: string): number {
  const [h, m] = time(iso).split(':').map(Number);
  return h * 60 + m;
}

export function BookingSection({ tab, detail }: { tab: string; detail: string }) {
  const { token, me, staff, go } = useStaff();
  const [day, setDay] = useState(isoDay());
  const [selected, setSelected] = useState<DayAppointment | null>(null);
  const [wizard, setWizard] = useState<WizardStart | null>(null);
  const list = useApi<{ appointments: DayAppointment[] }>(tab === 'day' ? `/appointments?date=${day}` : null, token);
  const requests = useApi<{ appointments: DayAppointment[] }>(
    tab === 'requests' ? '/appointments/requests' : null,
    token,
  );
  const canBook = me.role !== 'doctor';

  // "Дахин захиалах" from Нүүр arrives as rebook:<patient>:<service>:<doctor>.
  useEffect(() => {
    if (!detail.startsWith('rebook:')) return;
    const [, patientId, serviceId, doctorId] = detail.split(':');
    api<{ patient: { id: string; fullName: string } }>(`/patients/${patientId}`, { token })
      .then(({ patient }) => setWizard({ patient, serviceId, doctorId }))
      .catch(() => setWizard({}));
    go('booking', 'day');
  }, [detail, token, go]);

  const doctors = staff.filter((s) => s.role === 'doctor' && (me.role !== 'doctor' || s.id === me.id));
  const appts = list.data?.appointments ?? [];
  const reload = () => (tab === 'day' ? list.reload() : requests.reload());

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {tab === 'day' && (
          <>
            <Button size="sm" variant="ghost" onClick={() => setDay(addDays(day, -1))} title="Өмнөх өдөр">
              ‹
            </Button>
            <span className="font-medium" data-testid="grid-day">
              {weekdayShort(day)} {dayLabel(day)}
            </span>
            <Button size="sm" variant="ghost" onClick={() => setDay(addDays(day, 1))} title="Дараагийн өдөр">
              ›
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDay(isoDay())}>
              Өнөөдөр
            </Button>
          </>
        )}
        {canBook && (
          <Button className="ml-auto" onClick={() => setWizard({})}>
            + Шинэ захиалга
          </Button>
        )}
      </div>

      {tab === 'day' && (
        <Card testId="day-grid">
          <ErrorText>{list.error}</ErrorText>
          {doctors.length === 0 && <Empty>Эмч бүртгэгдээгүй байна. Профайл → Эмч нар хэсгээс урина уу.</Empty>}
          <div className="flex gap-2 overflow-x-auto">
            <div className="relative w-10 shrink-0" style={{ height: (END_MIN - START_MIN) * PX + 32 }}>
              {Array.from({ length: 13 }, (_, i) => (
                <span key={i} className="absolute text-xs text-white/70" style={{ top: 32 + i * 60 * PX - 6 }}>
                  {String(8 + i).padStart(2, '0')}:00
                </span>
              ))}
            </div>
            {doctors.map((d) => (
              <div key={d.id} className="min-w-40 flex-1">
                <div className="h-8 truncate text-center text-sm font-medium">{d.fullName || 'Нэргүй эмч'}</div>
                <div className="relative rounded-2xl bg-white/10" style={{ height: (END_MIN - START_MIN) * PX }}>
                  {appts
                    .filter((a) => a.doctorId === d.id)
                    .map((a) => {
                      const top = (minutesOf(a.startsAt) - START_MIN) * PX;
                      const height = Math.max(24, (minutesOf(a.endsAt) - minutesOf(a.startsAt)) * PX - 2);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          data-testid="grid-item"
                          onClick={() => setSelected(a)}
                          className={`absolute inset-x-1 overflow-hidden rounded-xl px-2 py-1 text-left text-xs shadow ${STATUS_COLORS[a.status]}`}
                          style={{ top, height }}
                        >
                          <b>{time(a.startsAt)}</b> {a.patientName} · {a.serviceName} · {STATUS_LABELS[a.status]}
                        </button>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'requests' && (
        <Card title="Баталгаажуулах хүсэлтүүд" testId="requests">
          <ErrorText>{requests.error}</ErrorText>
          {requests.data?.appointments.length === 0 && <Empty>Хүлээгдэж буй хүсэлт алга.</Empty>}
          <ul className="flex flex-col gap-2">
            {requests.data?.appointments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/10 p-3">
                <span className="flex-1">
                  <b>
                    {date(a.startsAt)} {time(a.startsAt)}
                  </b>{' '}
                  {a.patientName} · {a.patientPhone} · {a.serviceName} · {a.doctorName}
                </span>
                <Button size="sm" onClick={() => setSelected(a)}>
                  Нээх
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {selected && <AppointmentDialog appt={selected} onClose={() => setSelected(null)} onChanged={reload} />}
      {wizard && <BookingWizard start={wizard} onClose={() => setWizard(null)} onBooked={reload} />}
    </>
  );
}
