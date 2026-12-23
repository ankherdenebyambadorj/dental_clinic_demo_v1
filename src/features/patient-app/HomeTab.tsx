import { BookOpen } from 'lucide-react';
import { useState } from 'react';
import { ApiError } from '../../lib/api';
import { usePatient } from './context';
import type { Appointment } from './types';
import { Button, Card, ErrorText, Sheet, Switch } from './ui';

export type Tab = 'bookings' | 'treatment' | 'payments' | 'profile';

export const isUpcoming = (a: Appointment, now = new Date()) =>
  a.status !== 'cancelled' && a.status !== 'done' && new Date(a.endsAt) > now;

export function totalBalance(invoices: { balance: number }[]): number {
  return invoices.reduce((sum, i) => sum + Math.max(i.balance, 0), 0);
}

export function RulesButton() {
  const { data } = usePatient();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)} className="w-full">
        <BookOpen aria-hidden className="h-4 w-4" />
        Дүрэм
      </Button>
      {open && (
        <Sheet title="Дүрэм" onClose={() => setOpen(false)}>
          <ul className="flex list-disc flex-col gap-2 pl-5">
            {data.rules.texts.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}

export function ReminderSwitch() {
  const { data, change, update, canChange } = usePatient();
  const [error, setError] = useState<string | null>(null);
  const toggle = async (on: boolean) => {
    setError(null);
    try {
      const r = await change<{ remindersEnabled: boolean }>('/me/preferences', { remindersEnabled: on }, 'PATCH');
      update({ remindersEnabled: r.remindersEnabled });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Алдаа гарлаа. Дахин оролдоно уу.');
    }
  };
  return (
    <>
      <Switch label="Цаг сануулах дуудлага" checked={data.remindersEnabled} disabled={!canChange} onChange={toggle} />
      <ErrorText text={error} />
    </>
  );
}

/** "From 2027.01.05 the rules change": shown before and for two weeks after the date. */
export function RuleNotice() {
  const { data } = usePatient();
  const notice = data.rules.notice;
  if (!notice) return null;
  const day = notice.effectiveFrom.replaceAll('-', '.');
  return (
    <Card>
      <div data-testid="rule-notice">
        <h3 className="mb-2 font-extrabold">
          {notice.upcoming ? `${day}-аас дүрэм өөрчлөгдөнө` : `${day}-аас дүрэм өөрчлөгдсөн`}
        </h3>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
          {notice.texts.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
