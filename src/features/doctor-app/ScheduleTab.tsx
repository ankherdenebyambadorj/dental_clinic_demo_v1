import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { dayLabel, isoDay, time, weekdayShort } from '../../lib/format';
import { Card, Empty } from '../mobile/ui';
import { AppointmentRow } from './AppointmentRow';
import { useDoctor } from './context';
import { dayTimeline, minutesLabel } from './schedule';
import { VisitSheet } from './VisitSheet';

const WEEK = 7;

/** Хуваарь: a week strip, the chosen day's appointments and the free gaps between them. */
export function ScheduleTab() {
  const { data, openPatient } = useDoctor();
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
          className="rounded-full p-1 hover:bg-white/15 disabled:opacity-40"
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
                className={`flex flex-1 flex-col items-center rounded-2xl py-1.5 text-xs transition ${active ? 'bg-white text-slate-800 shadow' : 'bg-white/15'} ${d.hours ? '' : 'opacity-60'}`}
              >
                <span>{weekdayShort(d.date)}</span>
                <span className="text-base font-semibold">{Number(d.date.slice(8))}</span>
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
          className="rounded-full p-1 hover:bg-white/15 disabled:opacity-40"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
      {day && (
        <Card testId="day-view">
          <h2 className="mb-3 font-semibold">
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
                />
              ) : (
                <li
                  key={`gap-${item.gap.start}`}
                  data-testid="free-gap"
                  className="rounded-2xl border border-dashed border-white/50 px-3 py-2 text-sm"
                >
                  Сул: {item.gap.start}–{item.gap.end} ({minutesLabel(item.gap.minutes)})
                </li>
              ),
            )}
          </ul>
        </Card>
      )}
      {visitId && <VisitSheet visitId={visitId} onClose={() => setVisitId(null)} />}
    </>
  );
}
