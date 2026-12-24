import { useEffect, useState } from 'react';
import { dayLabel, isoDay, weekdayShort } from '../../lib/format';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import type { DayAppointment } from '../../lib/types';
import { Button, Card, Empty, ErrorText, Select } from '../shell/ui';
import { useStaff } from '../staff/context';
import { AppointmentDialog } from './AppointmentDialog';
import { BookingWizard, type WizardStart } from './BookingWizard';
import { rangeLabel, rangeOf, shift, type CalendarDoctor, type CalendarView } from './calendar';
import { MonthGrid, TimeGrid } from './ScheduleViews';

const ALL = '';
const STEP: Record<CalendarView, string> = { day: 'өдөр', week: '7 хоног', month: 'сар' };

function viewOf(tab: string): CalendarView {
  return tab === 'week' || tab === 'month' ? tab : 'day';
}

/**
 * «Захиалга»: a day for every doctor, or one doctor's day, week or month, with their working
 * hours and days off. A doctor sees only themselves; the server enforces that as well.
 */
export function BookingSection({ tab, detail }: { tab: string; detail: string }) {
  const { token, me, staff, go } = useStaff();
  const view = viewOf(tab);
  const [day, setDay] = useState(isoDay());
  const [picked, setPicked] = useState(ALL);
  const [selected, setSelected] = useState<DayAppointment | null>(null);
  const [wizard, setWizard] = useState<WizardStart | null>(null);
  const canBook = me.role !== 'doctor';
  const doctors = staff.filter((s) => s.role === 'doctor' && (me.role !== 'doctor' || s.id === me.id));
  // Week and month are one doctor's; the day view may show all of them.
  const doctorId = me.role === 'doctor' ? me.id : view === 'day' ? picked : picked || (doctors[0]?.id ?? ALL);
  const range = rangeOf(view, day);
  const query = `from=${range.from}&days=${range.days}${doctorId ? `&doctorId=${doctorId}` : ''}`;
  const list = useApi<{ doctors: CalendarDoctor[] }>(`/appointments/calendar?${query}`, token);

  // "Дахин захиалах" from Нүүр arrives as rebook:<patient>:<service>:<doctor>.
  useEffect(() => {
    if (!detail.startsWith('rebook:')) return;
    const [, patientId, serviceId, doctorId] = detail.split(':');
    api<{ patient: { id: string; fullName: string } }>(`/patients/${patientId}`, { token })
      .then(({ patient }) => setWizard({ patient, serviceId, doctorId }))
      .catch(() => setWizard({}));
    go('booking', 'day');
  }, [detail, token, go]);

  const shown = list.data?.doctors ?? [];
  const reload = () => list.reload();
  const options = [
    ...(view === 'day' ? [{ value: ALL, label: 'Бүх эмч' }] : []),
    ...doctors.map((d) => ({ value: d.id, label: d.fullName || 'Нэргүй эмч' })),
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" onClick={() => setDay(shift(view, day, -1))} title={`Өмнөх ${STEP[view]}`}>
          ‹
        </Button>
        <span className="font-bold" data-testid="grid-day">
          {rangeLabel(view, day)}
        </span>
        <Button size="sm" variant="ghost" onClick={() => setDay(shift(view, day, 1))} title={`Дараагийн ${STEP[view]}`}>
          ›
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setDay(isoDay())}>
          Өнөөдөр
        </Button>
        {me.role !== 'doctor' && doctors.length > 0 && (
          <div className="w-48">
            <Select value={doctorId} onChange={setPicked} options={options} ariaLabel="Эмч сонгох" />
          </div>
        )}
        {canBook && (
          <Button className="ml-auto" onClick={() => setWizard({})}>
            + Шинэ захиалга
          </Button>
        )}
      </div>

      <Card testId="day-grid">
        <ErrorText>{list.error}</ErrorText>
        {doctors.length === 0 && <Empty>Эмч бүртгэгдээгүй байна. Профайл → Эмч нар хэсгээс урина уу.</Empty>}
        {view === 'day' && (
          <TimeGrid
            onPick={setSelected}
            columns={shown.map((d) => ({ key: d.id, title: d.fullName || 'Нэргүй эмч', day: d.days[0] }))}
          />
        )}
        {view === 'week' && shown[0] && (
          <TimeGrid
            narrow
            onPick={setSelected}
            columns={shown[0].days.map((d) => ({
              key: d.date,
              title: `${weekdayShort(d.date)} ${dayLabel(d.date).slice(5)}`,
              day: d,
            }))}
          />
        )}
        {view === 'month' && shown[0] && (
          <MonthGrid
            days={shown[0].days}
            month={day.slice(0, 7)}
            onOpenDay={(date) => {
              setDay(date);
              go('booking', 'day');
            }}
          />
        )}
      </Card>

      {selected && <AppointmentDialog appt={selected} onClose={() => setSelected(null)} onChanged={reload} />}
      {wizard && <BookingWizard start={wizard} onClose={() => setWizard(null)} onBooked={reload} />}
    </>
  );
}
