import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { dateTime, money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { Button, Card, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';

type Closing = {
  date: string;
  expected: number;
  closing: { counted: number; difference: number; reason: string; createdAt: string } | null;
};

/** Cash count at the end of the day: what reception counted against the system's cash total. */
export function CashCount({ day }: { day: string }) {
  const { token } = useStaff();
  const data = useApi<Closing>(`/cash-closings?date=${day}`, token);
  const [counted, setCounted] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const d = data.data;
  const diff = counted === '' || !d ? 0 : Number(counted) - d.expected;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/cash-closings', { token, body: { date: day, counted: Number(counted), reason } });
      setCounted('');
      setReason('');
      data.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Бэлэн мөнгө тоолох" testId="cash-count">
      <ErrorText>{data.error}</ErrorText>
      {d?.closing ? (
        <dl className="grid gap-2 text-sm sm:grid-cols-3" data-testid="cash-closed">
          <div className="glass-item p-3">
            <dt className="text-xs text-ink-2">Системийн дүн</dt>
            <dd className="font-extrabold">{money(d.expected)}</dd>
          </div>
          <div className="glass-item p-3">
            <dt className="text-xs text-ink-2">Тоолсон</dt>
            <dd className="font-extrabold">{money(d.closing.counted)}</dd>
          </div>
          <div className={`p-3 ${d.closing.difference === 0 ? 'glass-item' : 'rounded-2xl bg-warn-bg/70'}`}>
            <dt className="text-xs text-ink-2">Зөрүү</dt>
            <dd className="font-extrabold" data-testid="cash-difference">
              {d.closing.difference > 0 ? '+' : d.closing.difference < 0 ? '−' : ''}
              {money(Math.abs(d.closing.difference))}
            </dd>
          </div>
          <p className="text-xs text-ink-2 sm:col-span-3">
            Хаасан: {dateTime(d.closing.createdAt)}
            {d.closing.reason && ` · Шалтгаан: ${d.closing.reason}`}
          </p>
        </dl>
      ) : (
        d && (
          <div className="flex flex-col gap-3">
            <p className="text-sm">
              Системээр бэлнээр авсан: <b>{money(d.expected)}</b>. Кассандаа байгаа мөнгөө тоолоод оруулна уу.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Тоолсон бэлэн (₮)">
                <TextInput
                  value={counted}
                  onChange={(v) => setCounted(v.replace(/\D/g, '').slice(0, 10))}
                  inputMode="numeric"
                  ariaLabel="Тоолсон бэлэн мөнгө"
                />
              </Field>
              {counted !== '' && diff !== 0 && (
                <Field label={`Зөрүү ${diff > 0 ? '+' : '−'}${money(Math.abs(diff))}: шалтгаан`}>
                  <TextInput
                    value={reason}
                    onChange={setReason}
                    maxLength={300}
                    ariaLabel="Зөрүүний шалтгаан"
                    placeholder="Жишээ нь: хариулт буруу өгсөн"
                  />
                </Field>
              )}
              <Button disabled={counted === '' || busy} onClick={() => void save()}>
                Өдрийг хаах
              </Button>
            </div>
            <ErrorText>{error}</ErrorText>
          </div>
        )
      )}
    </Card>
  );
}
