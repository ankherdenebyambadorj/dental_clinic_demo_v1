import { useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import type { Clinic } from '../clinic/useClinic';
import { ClinicHeader } from '../shell/Glass';
import { fetchOptions, submitBooking, TIME_ERROR_CODES } from './bookingApi';
import { Alert, FieldStep, PrimaryButton, Question } from './BookingUi';
import { BranchStep, DateStep, DoctorStep, ServiceStep, TimeStep } from './ChoiceSteps';
import {
  ANY_DOCTOR,
  chooseBranch,
  chooseDate,
  chooseDoctor,
  chooseService,
  EMPTY_DRAFT,
  nextStep,
  STEPS,
  type BookingOptions,
  type Draft,
  type Step,
} from './flow';
import { donePhoneText, formatDate, validateName, validatePhone } from './format';

const CONFIRM_NOTE = 'Ресепшн утсаар баталгаажуулна. Солих, цуцлах бол 24 цагийн өмнө залгана.';
const STEP_LABELS: Record<Exclude<Step, 'confirm' | 'done'>, string> = {
  branch: 'Салбар',
  service: 'Үйлчилгээ',
  doctor: 'Эмч',
  date: 'Өдөр',
  time: 'Цаг',
  name: 'Нэр',
  phone: 'Утас',
};
type AnswerStep = keyof typeof STEP_LABELS;
const ANSWER_STEPS = STEPS.filter((s): s is AnswerStep => s !== 'confirm');

function answerText(step: AnswerStep, d: Draft, o: BookingOptions): string | null {
  switch (step) {
    case 'branch':
      return o.branches.find((b) => b.id === d.branchId)?.name ?? null;
    case 'service':
      return o.services.find((s) => s.id === d.serviceId)?.name ?? null;
    case 'doctor':
      return d.doctorId === ANY_DOCTOR ? 'Аль ч эмч' : (o.doctors.find((x) => x.id === d.doctorId)?.fullName ?? null);
    case 'date':
      return d.date && formatDate(d.date);
    case 'time':
      return d.slot?.time ?? null;
    case 'name':
      return validateName(d.fullName) ? null : d.fullName;
    case 'phone':
      return validatePhone(d.phone) ? null : d.phone;
  }
}

/** Public online booking: one question per screen, no sign-in. */
export function BookingPage({ clinic }: { clinic: Clinic }) {
  const [options, setOptions] = useState<BookingOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [step, setStep] = useState<Step>('branch');
  const [timeNotice, setTimeNotice] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetchOptions()
      .then(setOptions)
      .catch((e: unknown) => setLoadError(e instanceof Error ? e.message : 'Сүлжээний алдаа гарлаа.'));
  }, []);

  const go = (to: Step) => {
    setSendError(null);
    if (to !== 'time') setTimeNotice(null);
    setStep(to);
  };
  const answer = (from: Step, next: Draft) => {
    setDraft(next);
    go(nextStep(from, next));
  };

  const send = async () => {
    setSending(true);
    setSendError(null);
    try {
      await submitBooking(draft);
      setStep('done');
    } catch (e) {
      if (e instanceof ApiError && TIME_ERROR_CODES.has(e.code)) {
        setDraft({ ...draft, slot: null });
        setTimeNotice(e.message);
        setStep('time');
      } else {
        setSendError(e instanceof Error ? e.message : 'Сүлжээний алдаа гарлаа. Дахин оролдоно уу.');
      }
    } finally {
      setSending(false);
    }
  };

  const index = STEPS.indexOf(step as (typeof STEPS)[number]);
  const branch = options?.branches.find((b) => b.id === draft.branchId);

  return (
    <main className="flex min-h-dvh justify-center p-2.5 text-ink sm:items-center sm:p-6">
      <section className="glass-pane rise flex w-full max-w-[440px] flex-col overflow-hidden rounded-[36px] bg-paper/20 backdrop-blur-[9px]">
        <div className="flex flex-col gap-3 border-b border-white/85 bg-white/46 px-5 pt-[18px] pb-3">
          <ClinicHeader clinic={clinic} linkToSite />
          {options && step !== 'done' && (
            <>
              <div className="grid grid-cols-[88px_minmax(0,1fr)_88px] items-center">
                {index > 0 ? (
                  <button
                    type="button"
                    className="min-h-11 text-left text-base font-bold"
                    onClick={() => go(STEPS[index - 1])}
                  >
                    ‹ Буцах
                  </button>
                ) : (
                  <span />
                )}
                <span className="text-center text-[15px] font-extrabold">Цаг захиалах</span>
                <span data-testid="step-counter" className="muted text-right text-[13px] font-bold">
                  Алхам {index + 1}/{STEPS.length}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Захиалгын явц"
                aria-valuemin={1}
                aria-valuemax={STEPS.length}
                aria-valuenow={index + 1}
                className="h-[5px] overflow-hidden rounded-full bg-ink/15"
              >
                <div
                  className="h-full rounded-full bg-ink transition-[width] duration-500"
                  style={{ width: `${((index + 1) / STEPS.length) * 100}%` }}
                />
              </div>
            </>
          )}
        </div>
        <div className="flex flex-col gap-5 px-5 pt-3 pb-6">
          {loadError && <Alert>{loadError}</Alert>}
          {!options && !loadError && (
            <p role="status" className="flex items-center justify-center gap-3 py-8 font-bold">
              <span className="spinner" aria-hidden />
              Ачаалж байна…
            </p>
          )}
          {options && step !== 'done' && (
            <>
              {step !== 'confirm' && (
                <div className="flex flex-wrap gap-2" aria-label="Таны сонголт">
                  {ANSWER_STEPS.slice(0, index).map((s) => {
                    const text = answerText(s, draft, options);
                    return text ? (
                      <button
                        key={s}
                        type="button"
                        title={`${STEP_LABELS[s]} засах`}
                        onClick={() => go(s)}
                        className="min-h-8 rounded-2xl border border-white bg-white/70 px-3 text-[12.5px] font-bold hover:bg-white"
                      >
                        {text}
                      </button>
                    ) : null;
                  })}
                </div>
              )}
              {step === 'branch' && (
                <BranchStep
                  options={options}
                  draft={draft}
                  onPick={(id) => answer('branch', chooseBranch(draft, id, options))}
                />
              )}
              {step === 'service' && (
                <ServiceStep
                  options={options}
                  draft={draft}
                  onPick={(id) => answer('service', chooseService(draft, id))}
                />
              )}
              {step === 'doctor' && (
                <DoctorStep
                  options={options}
                  draft={draft}
                  onPick={(id) => answer('doctor', chooseDoctor(draft, id))}
                />
              )}
              {step === 'date' && (
                <DateStep options={options} draft={draft} onPick={(date) => answer('date', chooseDate(draft, date))} />
              )}
              {step === 'time' && (
                <TimeStep draft={draft} notice={timeNotice} onPick={(slot) => answer('time', { ...draft, slot })} />
              )}
              {step === 'name' && (
                <FieldStep
                  question="Таны нэр хэн бэ?"
                  label="Нэр"
                  initial={draft.fullName}
                  autoComplete="name"
                  validate={validateName}
                  onDone={(fullName) => answer('name', { ...draft, fullName })}
                />
              )}
              {step === 'phone' && (
                <FieldStep
                  question="Холбогдох утасны дугаар?"
                  label="Утас (8 орон)"
                  initial={draft.phone}
                  inputMode="numeric"
                  autoComplete="tel"
                  validate={validatePhone}
                  onDone={(phone) => answer('phone', { ...draft, phone })}
                />
              )}
              {step === 'confirm' && (
                <div className="flex flex-col gap-3">
                  <Question>Захиалгаа шалгана уу</Question>
                  <dl className="flex flex-col gap-2">
                    {ANSWER_STEPS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => go(s)}
                        className="glass-item flex min-h-[50px] items-center justify-between gap-3 px-3.5 text-left"
                      >
                        <dt className="muted text-[13px]">{STEP_LABELS[s]}</dt>
                        <dd className="flex-1 text-right text-[15px] font-extrabold">
                          {answerText(s, draft, options)}
                        </dd>
                        <span aria-hidden className="text-[12.5px] font-bold underline">
                          Засах
                        </span>
                      </button>
                    ))}
                  </dl>
                  <p className="muted text-sm">{CONFIRM_NOTE}</p>
                  {sendError && <Alert>{sendError}</Alert>}
                  <PrimaryButton onClick={send} disabled={sending}>
                    {sending ? 'Илгээж байна…' : 'Захиалга илгээх'}
                  </PrimaryButton>
                </div>
              )}
            </>
          )}
          {step === 'done' && (
            <div className="flex flex-col gap-3 text-center" data-testid="booking-done">
              <Question>Таны хүсэлт илгээгдлээ</Question>
              {draft.date && draft.slot && (
                <p>
                  {formatDate(draft.date)}, {draft.slot.time}
                  {branch ? ` · ${branch.name}` : ''}
                </p>
              )}
              <p data-testid="done-phone">{donePhoneText(branch?.phone ?? null, clinic.phone)}</p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
