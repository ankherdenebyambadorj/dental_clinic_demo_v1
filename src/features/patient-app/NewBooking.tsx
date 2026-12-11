import { ChevronLeft } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from '../../lib/api';
import { usePatient } from './context';
import { formatDateTime, formatMoney, openDates } from './format';
import { DAYS_AHEAD, TimeChooser } from './TimeChooser';
import type { BookingOptions } from './types';
import { Button, Card, ErrorText } from '../mobile/ui';

type Step = 'branch' | 'service' | 'doctor' | 'time' | 'confirm' | 'sent';
const ANY_DOCTOR = '';

/** A new booking, one question at a time. It is a request until reception confirms it. */
export function NewBooking({ onDone }: { onDone: () => void }) {
  const { change, reload, canChange } = usePatient();
  const [options, setOptions] = useState<BookingOptions | null>(null);
  const [step, setStep] = useState<Step>('branch');
  const [branchId, setBranchId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [doctorId, setDoctorId] = useState(ANY_DOCTOR);
  const [startsAt, setStartsAt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<Step[]>([]);

  useEffect(() => {
    api<BookingOptions>('/public/booking-options')
      .then((o) => {
        setOptions(o);
        if (o.branches.length === 1) {
          setBranchId(o.branches[0].id);
          setStep('service');
        }
      })
      .catch(() => setError('Мэдээлэл ачаалж чадсангүй. Дахин оролдоно уу.'));
  }, []);

  const go = (next: Step) => {
    setHistory((h) => [...h, step]);
    setStep(next);
  };
  const back = () => {
    const prev = history.at(-1);
    if (!prev) return onDone();
    setHistory((h) => h.slice(0, -1));
    setStep(prev);
  };

  const branch = options?.branches.find((b) => b.id === branchId);
  const service = options?.services.find((s) => s.id === serviceId);
  const doctors = options?.doctors.filter((d) => d.branchId === branchId) ?? [];
  const doctor = doctors.find((d) => d.id === doctorId);
  const dates = useMemo(() => (branch ? openDates(new Date(), DAYS_AHEAD, branch.hours) : []), [branch]);
  const timesPath = useCallback(
    (date: string) =>
      `/me/available-times?date=${date}&branchId=${branchId}&serviceId=${serviceId}${doctorId ? `&doctorId=${doctorId}` : ''}`,
    [branchId, serviceId, doctorId],
  );

  const submit = async () => {
    setError(null);
    try {
      await change('/me/appointments', { branchId, serviceId, doctorId: doctorId || null, startsAt });
      await reload();
      go('sent');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Алдаа гарлаа. Дахин оролдоно уу.');
    }
  };

  const choice = (key: string, label: string, sub: string | null, onClick: () => void) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      className="flex w-full flex-col items-start rounded-2xl bg-white/15 px-4 py-3 text-left hover:bg-white/25"
    >
      <span className="font-medium">{label}</span>
      {sub && <span className="text-sm text-white/80">{sub}</span>}
    </button>
  );

  return (
    <Card testId="new-booking">
      <div className="mb-4 flex items-center gap-2">
        {step !== 'sent' && (
          <button type="button" aria-label="Буцах" onClick={back} className="rounded-full p-1 hover:bg-white/10">
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        <h2 className="text-lg font-semibold">Шинэ цаг захиалах</h2>
      </div>
      <ErrorText text={error} />
      {!options && !error && <p className="text-white/80">Ачаалж байна…</p>}
      {options && step === 'branch' && (
        <Question text="Аль салбарт ирэх вэ?">
          {options.branches.map((b) =>
            choice(b.id, b.name, b.address || null, () => {
              setBranchId(b.id);
              go('service');
            }),
          )}
        </Question>
      )}
      {options && step === 'service' && (
        <Question text="Ямар үйлчилгээ авах вэ?">
          {options.services.map((s) =>
            choice(s.id, s.name, `${s.minutes} минут · ${formatMoney(s.price)}`, () => {
              setServiceId(s.id);
              go('doctor');
            }),
          )}
        </Question>
      )}
      {options && step === 'doctor' && (
        <Question text="Аль эмчид үзүүлэх вэ?">
          {choice('any', 'Аль ч эмч', 'Сул эмчийг эмнэлэг сонгоно', () => {
            setDoctorId(ANY_DOCTOR);
            go('time');
          })}
          {doctors.map((d) =>
            choice(d.id, d.fullName, null, () => {
              setDoctorId(d.id);
              go('time');
            }),
          )}
        </Question>
      )}
      {step === 'time' && (
        <TimeChooser
          dates={dates}
          timesPath={timesPath}
          onPick={(t) => {
            setStartsAt(t);
            go('confirm');
          }}
        />
      )}
      {step === 'confirm' && (
        <Question text="Захиалгаа шалгана уу">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-white/80">Салбар</dt>
            <dd>{branch?.name}</dd>
            <dt className="text-white/80">Үйлчилгээ</dt>
            <dd>{service?.name}</dd>
            <dt className="text-white/80">Эмч</dt>
            <dd>{doctor?.fullName ?? 'Аль ч эмч'}</dd>
            <dt className="text-white/80">Цаг</dt>
            <dd>{formatDateTime(startsAt)}</dd>
          </dl>
          <Button disabled={!canChange} onClick={submit}>
            Захиалга илгээх
          </Button>
        </Question>
      )}
      {step === 'sent' && (
        <div className="flex flex-col gap-4" role="status">
          <p>Хүсэлт илгээгдлээ. Ресепшн баталгаажуулсны дараа "Баталгаажсан" болно.</p>
          <Button onClick={onDone}>Захиалга руу буцах</Button>
        </div>
      )}
    </Card>
  );
}

function Question({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-medium">{text}</h3>
      {children}
    </div>
  );
}
