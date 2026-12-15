import { NextPaymentNote } from './NextPaymentNote';
import { soonestPayment } from './payments';
import { BookOpen, CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { ApiError } from '../../lib/api';
import { AppointmentCard } from './AppointmentCard';
import { CallReceptionButton } from './CallReception';
import { FamilyCard } from './FamilyCard';
import { RatingCard } from './RatingCard';
import { usePatient } from './context';
import { formatMoney } from './format';
import type { Appointment } from './types';
import { Button, Card, ErrorText, Sheet, Switch } from '../mobile/ui';

export type Tab = 'home' | 'bookings' | 'treatment' | 'payments' | 'profile';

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

export function HomeTab({ go }: { go: (tab: Tab, newBooking?: boolean) => void }) {
  const { data, clinic } = usePatient();
  const next = data.appointments.filter((a) => isUpcoming(a)).sort((x, y) => x.startsAt.localeCompare(y.startsAt))[0];
  const { done, total } = data.treatment.progress;
  const doctors = [...new Set(data.appointments.filter((a) => a.status !== 'cancelled').map((a) => a.doctorName))];
  const balance = totalBalance(data.invoices);
  const nextPayment = soonestPayment(data.invoices);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-extrabold">Сайн байна уу, {data.patient.fullName}</h2>
      {next ? (
        <AppointmentCard appointment={next} showActions />
      ) : (
        <Card>
          <p>Ирэх цаг алга.</p>
        </Card>
      )}
      <RatingCard />
      <RuleNotice />
      <div className="grid grid-cols-2 gap-2">
        <RulesButton />
        <CallReceptionButton clinic={clinic} />
      </div>
      <Card>
        <ReminderSwitch />
      </Card>
      <Card>
        <h3 className="mb-2 font-extrabold">Эмчилгээний явц</h3>
        {total > 0 ? (
          <>
            <div className="h-3 overflow-hidden rounded-full bg-white/50" aria-hidden>
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${Math.round((done / total) * 100)}%` }}
              />
            </div>
            <p className="mt-2 text-sm" data-testid="progress">
              {done}/{total} алхам хийгдсэн
            </p>
          </>
        ) : (
          <p className="text-sm text-ink-2">Идэвхтэй эмчилгээ алга.</p>
        )}
      </Card>
      <button type="button" onClick={() => go('payments')} className="text-left">
        <Card>
          <h3 className="font-extrabold">Үлдэгдэл</h3>
          <p className="text-2xl font-extrabold" data-testid="balance">
            {formatMoney(balance)}
          </p>
          {nextPayment && <NextPaymentNote payment={nextPayment} />}
        </Card>
      </button>
      {doctors.length > 0 && (
        <Card>
          <h3 className="mb-2 font-extrabold">Миний эмч нар</h3>
          <ul className="flex flex-col gap-1">
            {doctors.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </Card>
      )}
      <FamilyCard />
      <Button onClick={() => go('bookings', true)}>
        <CalendarPlus aria-hidden className="h-4 w-4" />
        Шинэ цаг захиалах
      </Button>
    </div>
  );
}
