import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { addDays, date, isoDay } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDraft } from '../../lib/useDraft';
import type { WeekHours } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Button, Card, Empty, ErrorText, Field, Select, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { WeekHoursEditor } from './WeekHoursEditor';

type Schedule = { workHours: WeekHours; days: { id: string; workDate: string; isDayOff: boolean; note: string }[] };

/** Working days, start and end time, and days off for one doctor. */
export function DoctorScheduleCard() {
  const { token, staff, reloadLists } = useStaff();
  const toast = useToast();
  const doctors = staff.filter((s) => s.role === 'doctor');
  const [doctorId, setDoctorId] = useState('');
  const current = doctorId || doctors[0]?.id || '';
  const data = useApi<Schedule>(current ? `/team/doctors/${current}/schedule` : null, token);
  const [draftHours, setHours] = useDraft(data.data, (s): WeekHours => s.workHours ?? {});
  const hours = draftHours ?? {};
  const [offDay, setOffDay] = useState(addDays(isoDay(), 1));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<unknown>, message: string) => {
    setError(null);
    try {
      await fn();
      toast(message);
      data.reload();
      reloadLists();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const saveHours = () =>
    run(() => api(`/team/doctors/${current}/hours`, { token, method: 'PUT', body: { workHours: hours } }), 'Хадгаллаа');
  const setDay = (day: string, isDayOff: boolean) =>
    run(
      () =>
        api(`/team/doctors/${current}/schedule/${day}`, {
          token,
          method: 'PUT',
          body: { isDayOff, note: isDayOff ? note : '' },
        }),
      isDayOff ? 'Амралтын өдөр нэмлээ' : 'Ажлын өдөр болголоо',
    );

  if (doctors.length === 0)
    return (
      <Card title="Эмчийн хуваарь">
        <Empty>Эмч бүртгэгдээгүй байна.</Empty>
      </Card>
    );
  const offDays = (data.data?.days ?? []).filter((d) => d.isDayOff);
  return (
    <Card title="Эмчийн хуваарь" testId="doctor-schedule-card">
      <Field label="Эмч">
        <Select
          value={current}
          onChange={setDoctorId}
          options={doctors.map((d) => ({ value: d.id, label: d.fullName }))}
          ariaLabel="Эмч сонгох"
        />
      </Field>
      <div className="mt-3">
        <WeekHoursEditor value={hours} onChange={setHours} />
      </div>
      <div className="mt-3">
        <Button disabled={data.loading || !data.data} onClick={() => void saveHours()}>
          Хуваарь хадгалах
        </Button>
      </div>
      <h3 className="mt-5 mb-2 font-extrabold">Амралтын өдөр</h3>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Өдөр">
          <TextInput type="date" value={offDay} onChange={setOffDay} ariaLabel="Амралтын өдөр" />
        </Field>
        <Field label="Тайлбар">
          <TextInput value={note} onChange={setNote} ariaLabel="Амралтын тайлбар" />
        </Field>
        <Button disabled={!offDay} onClick={() => void setDay(offDay, true)}>
          Амралт нэмэх
        </Button>
      </div>
      <ErrorText>{error ?? data.error}</ErrorText>
      <ul className="mt-3 flex flex-col gap-2">
        {offDays.map((d) => (
          <li key={d.id} className="flex items-center gap-3 rounded-2xl bg-white/40 p-3 text-sm">
            <span className="flex-1">
              {date(d.workDate)} {d.note && `· ${d.note}`}
            </span>
            <Button size="sm" variant="ghost" onClick={() => void setDay(d.workDate, false)}>
              Ажлын өдөр болгох
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
