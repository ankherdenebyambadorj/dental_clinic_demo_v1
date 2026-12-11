import { useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import type { Clinic } from '../clinic/useClinic';
import { ClinicHeader, GlassPage } from '../shell/Glass';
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
    <GlassPage>
      <div className="flex flex-col gap-5">
        <ClinicHeader clinic={clinic} linkToSite />
        {loadError && <Alert>{loadError}</Alert>}
        {!options && !loadError && <p role="status">Ачаалж байна…</p>}
        {options && step !== 'done' && (
          <>
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-sm">
                {index > 0 ? (
                  <button type="button" className="font-medium hover:underline" onClick={() => go(STEPS[index - 1])}>
                    ‹ Буцах
                  </button>
                ) : (
                  <span />
                )}
                <span data-testid="step-counter">
                  Алхам {index + 1}/{STEPS.length}
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuemin={1}
                aria-valuemax={STEPS.length}
                aria-valuenow={index + 1}
                className="h-1.5 overflow-hidden rounded-full bg-white/25"
              >
                <div
                  className="h-full rounded-full bg-white transition-all"
                  style={{ width: `${((index + 1) / STEPS.length) * 100}%` }}
                />
              </div>
            </div>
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
                      className="rounded-full border border-white/40 bg-white/20 px-3 py-1 text-sm hover:bg-white/30"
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
              <DoctorStep options={options} draft={draft} onPick={(id) => answer('doctor', chooseDoctor(draft, id))} />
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
                <dl className="flex flex-col divide-y divide-white/20 rounded-2xl bg-white/15">
                  {ANSWER_STEPS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => go(s)}
                      className="flex justify-between gap-3 px-4 py-2 text-left hover:bg-white/10"
                    >
                      <dt className="text-white/80">{STEP_LABELS[s]}</dt>
                      <dd className="text-right font-medium">{answerText(s, draft, options)}</dd>
                    </button>
                  ))}
                </dl>
                <p className="text-sm text-white/90">{CONFIRM_NOTE}</p>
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
    </GlassPage>
  );
}
