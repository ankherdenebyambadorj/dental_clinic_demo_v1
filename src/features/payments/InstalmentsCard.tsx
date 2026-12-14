import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { date, isoDay, money } from '../../lib/format';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { draftInstalments, type InstalmentRow } from './instalments';

export interface Instalments {
  items: { dueDate: string; amount: number }[];
  next: { dueDate: string; amount: number; overdue: boolean } | null;
}

const digits = (v: string) => v.replace(/\D/g, '').slice(0, 9);

/** "Хуваан төлөх": the schedule for what the invoice still owes; the patient sees the next date in /app. */
export function InstalmentsCard(props: {
  invoiceId: string;
  balance: number;
  instalments: Instalments | null;
  onChanged: () => void;
}) {
  const { token } = useStaff();
  const toast = useToast();
  const [rows, setRows] = useState<InstalmentRow[] | null>(null);
  const [stopping, setStopping] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const plan = props.instalments;
  const sum = (rows ?? []).reduce((s, r) => s + Number(r.amount || 0), 0);

  const save = async () => {
    if (!rows) return;
    setError(null);
    try {
      const items = rows.map((r) => ({ dueDate: r.dueDate, amount: Number(r.amount) }));
      await api(`/invoices/${props.invoiceId}/instalments`, { token, method: 'PUT', body: { items } });
      toast('Хуваарь хадгаллаа');
      setRows(null);
      props.onChanged();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const stop = async () => {
    setError(null);
    try {
      await api(`/invoices/${props.invoiceId}/instalments/void`, { token, body: { reason: stopping } });
      toast('Хуваарийг цуцаллаа');
      setStopping(null);
      props.onChanged();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const update = (i: number, patch: Partial<InstalmentRow>) =>
    setRows((r) => r && r.map((row, n) => (n === i ? { ...row, ...patch } : row)));

  if (!plan && props.balance <= 0) return null;
  return (
    <Card
      title="Хуваан төлөх"
      testId="instalments"
      actions={
        props.balance > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setRows(draftInstalments(props.balance, 3, isoDay()))}>
            {plan ? 'Хуваарь шинэчлэх' : 'Хуваарь гаргах'}
          </Button>
        )
      }
    >
      {!plan && (
        <p className="text-sm text-ink-2">Хуваарь алга. Үлдэгдлийг хэд хуваан төлөхийг тохиролцвол энд гаргана.</p>
      )}
      {plan && (
        <>
          <ul className="flex flex-col gap-1 text-sm">
            {plan.items.map((i) => (
              <li
                key={i.dueDate}
                className={`flex justify-between rounded-xl px-3 py-1.5 ${plan.next?.dueDate === i.dueDate ? 'glass-item font-bold' : ''}`}
              >
                <span>{date(i.dueDate)}</span>
                <span>{money(i.amount)}</span>
              </li>
            ))}
          </ul>
          {plan.next && (
            <p className={`mt-2 text-sm ${plan.next.overdue ? 'text-bad-fg' : ''}`} data-testid="instalment-next">
              {plan.next.overdue ? 'Хугацаа хэтэрсэн' : 'Дараагийн төлөлт'}: {date(plan.next.dueDate)} ·{' '}
              {money(plan.next.amount)}
            </p>
          )}
          <div className="mt-2">
            <Button size="sm" variant="ghost" onClick={() => setStopping('')}>
              Хуваарь цуцлах
            </Button>
          </div>
        </>
      )}
      <ErrorText>{error}</ErrorText>
      {rows && (
        <Dialog title="Хуваан төлөх хуваарь" onClose={() => setRows(null)}>
          <div className="flex flex-col gap-2">
            {rows.map((r, i) => (
              <div key={i} className="flex flex-wrap items-end gap-2">
                <Field label={`${i + 1}-р төлөлт`}>
                  <TextInput
                    type="date"
                    value={r.dueDate}
                    onChange={(dueDate) => update(i, { dueDate })}
                    ariaLabel={`${i + 1}-р төлөх огноо`}
                  />
                </Field>
                <Field label="Дүн">
                  <TextInput
                    value={r.amount}
                    inputMode="numeric"
                    onChange={(v) => update(i, { amount: digits(v) })}
                    ariaLabel={`${i + 1}-р төлөх дүн`}
                  />
                </Field>
                {rows.length > 1 && (
                  <Button size="sm" variant="ghost" onClick={() => setRows(rows.filter((_, n) => n !== i))}>
                    Хасах
                  </Button>
                )}
              </div>
            ))}
            {rows.length < 12 && (
              <div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setRows([...rows, { dueDate: rows.at(-1)?.dueDate ?? isoDay(), amount: '' }])}
                >
                  + Төлөлт нэмэх
                </Button>
              </div>
            )}
            <p className={`text-sm ${sum === props.balance ? '' : 'text-bad-fg'}`}>
              Нийлбэр {money(sum)} / үлдэгдэл {money(props.balance)}
            </p>
            <ErrorText>{error}</ErrorText>
            <Button disabled={sum !== props.balance} onClick={() => void save()}>
              Хадгалах
            </Button>
          </div>
        </Dialog>
      )}
      {stopping !== null && (
        <Dialog title="Хуваарь цуцлах" onClose={() => setStopping(null)}>
          <Field label="Шалтгаан">
            <TextInput value={stopping} onChange={setStopping} ariaLabel="Цуцлах шалтгаан" />
          </Field>
          <ErrorText>{error}</ErrorText>
          <div className="mt-3">
            <Button disabled={!stopping.trim()} onClick={() => void stop()}>
              Цуцлах
            </Button>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
