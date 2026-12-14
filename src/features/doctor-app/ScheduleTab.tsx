import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '../../lib/api';
import { clinicInstant, dayLabel, isoDay, time, weekdayShort } from '../../lib/format';
import { Card, Empty, ErrorText } from '../mobile/ui';
import { AppointmentRow } from './AppointmentRow';
import { useDoctor } from './context';
import { dayTimeline, minutesLabel } from './schedule';
import { TransferButton } from './TransferButton';
import type { DoctorAppointment, Gap } from './types';
import { VisitSheet } from './VisitSheet';
import { MySchedule } from '../team-desk/MySchedule';
import { useDoctorClient } from './teamClient';

const WEEK = 7;

/** Хуваарь: a week strip, the chosen day's appointments and the free gaps between them. */
export function ScheduleTab() {
  const { data, openPatient } = useDoctor();
  const client = useDoctorClient();
  const todayIndex = Math.max(
    0,
    data.days.findIndex((d) => d.date === isoDay()),
  );
  const [selected, setSelected] = useState(todayIndex);
  const [week, setWeek] = useState(Math.floor(todayIndex / WEEK));
  const [visitId, setVisitId] = useState<string | null>(null);
  const weeks = Math.ceil(data.days.length / WEEK);
  const strip = data.days.slice(week * WEEK, week * WEEK + WEEK);
  const day = data.days[selected];

  return (
    <>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Өмнөх 7 хоног"
          disabled={week === 0}
          onClick={() => setWeek((w) => w - 1)}
          className="rounded-full p-1 hover:bg-white/45 disabled:opacity-40"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div role="tablist" aria-label="7 хоног" className="flex flex-1 justify-between gap-1">
          {strip.map((d) => {
            const index = data.days.indexOf(d);
            const active = index === selected;
            return (
              <button
                key={d.date}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={dayLabel(d.date)}
                onClick={() => setSelected(index)}
                className={`flex flex-1 flex-col items-center rounded-2xl py-1.5 text-xs transition ${active ? 'bg-ink text-white shadow' : 'bg-white/45'} ${d.hours ? '' : 'opacity-60'}`}
              >
                <span>{weekdayShort(d.date)}</span>
                <span className="text-base font-extrabold">{Number(d.date.slice(8))}</span>
                <span className="h-1.5">
                  {d.appointments.length > 0 && '•'.repeat(Math.min(d.appointments.length, 3))}
                </span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          aria-label="Дараагийн 7 хоног"
          disabled={week >= weeks - 1}
          onClick={() => setWeek((w) => w + 1)}
          className="rounded-full p-1 hover:bg-white/45 disabled:opacity-40"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
      {day && (
        <Card testId="day-view">
          <h2 className="mb-3 font-extrabold">
            {dayLabel(day.date)} · {day.hours ? `${day.hours[0]}–${day.hours[1]}` : 'Амралтын өдөр'}
          </h2>
          {day.appointments.length === 0 && day.gaps.length === 0 && <Empty text="Цаг алга." />}
          <ul className="flex flex-col gap-2">
            {dayTimeline(day.appointments, day.gaps, time).map((item) =>
              item.kind === 'appointment' ? (
                <AppointmentRow
                  key={item.appointment.id}
                  appointment={item.appointment}
                  onOpen={() =>
                    item.appointment.visitId
                      ? setVisitId(item.appointment.visitId)
                      : openPatient(item.appointment.patientId)
                  }
                >
                  {canTransfer(item.appointment) && (
                    <div className="mt-1 flex justify-end">
                      <TransferButton appointment={item.appointment} compact />
                    </div>
                  )}
                </AppointmentRow>
              ) : (
                <GapRow key={`gap-${item.gap.start}`} day={day.date} gap={item.gap} />
              ),
            )}
          </ul>
        </Card>
      )}
      <Card testId="doctor-leave">
        <h2 className="mb-3 font-extrabold">Миний хуваарь, чөлөө</h2>
        <MySchedule client={client} me={{ id: data.profile.id, role: 'doctor' }} />
      </Card>
      {visitId && <VisitSheet visitId={visitId} onClose={() => setVisitId(null)} />}
    </>
  );
}

/** Not started and still ahead: the doctor may ask for another doctor to take it. */
const canTransfer = (a: DoctorAppointment) =>
  !a.visitId && ['requested', 'confirmed'].includes(a.status) && new Date(a.startsAt) > new Date();

/** A free gap; "Өвчтөн авч болно" tells reception the doctor can take a patient then. */
function GapRow({ day, gap }: { day: string; gap: Gap }) {
  const { change, canChange } = useDoctor();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const past = clinicInstant(day, gap.end) <= new Date();

  const offer = async () => {
    setError(null);
    try {
      await change('/doctor/free-gaps', {
        startsAt: clinicInstant(day, gap.start).toISOString(),
        endsAt: clinicInstant(day, gap.end).toISOString(),
      });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <li data-testid="free-gap" className="rounded-2xl border border-dashed border-white/80 px-3 py-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span>
          Сул: {gap.start}–{gap.end} ({minutesLabel(gap.minutes)})
        </span>
        {!past &&
          (sent ? (
            <span className="pill pill-ok px-3 text-xs" role="status">
              Ресепшнд мэдэгдлээ
            </span>
          ) : (
            <button
              type="button"
              disabled={!canChange}
              onClick={() => void offer()}
              className="rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
            >
              Өвчтөн авч болно
            </button>
          ))}
      </div>
      <ErrorText text={error} />
    </li>
  );
}
