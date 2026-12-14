import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { addDays, dayLabel, isoDay } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Empty, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';

type Holiday = { day: string; name: string };

/** One action closes every doctor and branch on that day; booking refuses it on the server. */
export function HolidaysCard() {
  const { token } = useStaff();
  const toast = useToast();
  const list = useApi<{ holidays: Holiday[] }>('/holidays', token);
  const [day, setDay] = useState(addDays(isoDay(), 1));
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    setError(null);
    try {
      const res = await api<{ affectedAppointments: number }>('/holidays', { token, body: { day, name } });
      toast(
        res.affectedAppointments > 0
          ? `Амралтын өдөр нэмлээ. Тэр өдөр ${res.affectedAppointments} захиалга байна, өвчтөнүүдтэй холбогдож шилжүүлнэ үү.`
          : 'Амралтын өдөр нэмлээ',
      );
      setName('');
      list.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const remove = async (h: Holiday) => {
    try {
      await api(`/holidays/${h.day}`, { token, method: 'DELETE' });
      toast('Амралтын өдрийг хаслаа');
      list.reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const today = isoDay();
  const rows = list.data?.holidays ?? [];
  return (
    <Card title="Нийтийн амралтын өдөр" testId="holidays-card">
      <ErrorText>{list.error}</ErrorText>
      <div className="grid gap-3 sm:grid-cols-[180px_1fr_auto] sm:items-end">
        <Field label="Өдөр">
          <TextInput type="date" value={day} onChange={setDay} ariaLabel="Амралтын өдөр сонгох" />
        </Field>
        <Field label="Нэр">
          <TextInput value={name} onChange={setName} maxLength={80} ariaLabel="Амралтын өдрийн нэр" />
        </Field>
        <Button disabled={!day || !name.trim()} onClick={() => void add()}>
          Бүх эмч, салбарыг хаах
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
      {list.data && rows.length === 0 && <Empty>Амралтын өдөр алга.</Empty>}
      <ul className="mt-3 flex flex-col gap-2">
        {rows.map((h) => (
          <li key={h.day} data-testid="holiday-row" className="flex items-center gap-3 rounded-2xl bg-white/40 p-3">
            <span className="flex-1">
              <span className="font-bold">{dayLabel(h.day)}</span> · {h.name}
            </span>
            {h.day >= today && (
              <Button size="sm" variant="ghost" onClick={() => void remove(h)}>
                Хасах
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
