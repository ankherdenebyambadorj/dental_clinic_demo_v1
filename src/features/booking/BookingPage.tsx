import { useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import type { Clinic } from '../clinic/useClinic';
import { SiteShell } from '../site/SiteFrame';
import { BookingDone } from './BookingDone';
import { BookingIntro } from './BookingIntro';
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
import { formatDate, validateName, validatePhone } from './format';
import { NearestSlotButton } from './NearestSlotButton';
import { prefillFromQuery } from './prefill';

const CONFIRM_NOTE = 'Сул цаг сонгосон тул захиалга шууд баталгаажна. Солих, цуцлах бол 24 цагийн өмнө залгана.';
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
  const [appointmentId, setAppointmentId] = useState<string | null>(null);

  useEffect(() => {
    fetchOptions()
      .then((o) => {
        // A service or doctor picked on the website skips those questions.
        const pre = prefillFromQuery(window.location.search, o);
        setDraft(pre.draft);
        setStep(pre.step);
        setOptions(o);
      })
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
      const { appointment } = await submitBooking(draft);
      setAppointmentId(appointment.id);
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
    <SiteShell clinic={clinic} active={null} brandHref={clinic.siteUrl ?? '/'} stickyBook={false}>
      <section
        className="gi-pad"
        style={{
          position: 'relative',
          maxWidth: 1280,
          margin: '0 auto',
          padding: 'calc(48px*var(--sx)) 40px calc(96px*var(--sx))',
        }}
      >
        <div className="gi-g gi-g12 grid items-start gap-6" style={{ gridTemplateColumns: 'repeat(12,minmax(0,1fr))' }}>
          <BookingIntro index={index} done={step === 'done'} />
          <div
            className="gi-glass flex flex-col overflow-hidden"
            style={{ gridColumn: 'span 7', borderRadius: 'calc(36px*var(--rs) + 8px)' }}
          >
            {options && step !== 'done' && (
              <div className="flex flex-col gap-3 border-b border-[var(--gi-line)] bg-[var(--gi-soft-bg)] px-6 pt-5 pb-4">
                <div className="grid grid-cols-[96px_minmax(0,1fr)_96px] items-center">
                  {index > 0 ? (
                    <button
                      type="button"
                      className="min-h-11 text-left text-base font-bold text-[var(--gi-ink)]"
                      onClick={() => go(STEPS[index - 1])}
                    >
                      ‹ Буцах
                    </button>
                  ) : (
                    <span />
                  )}
                  <span className="text-center text-[15px] font-extrabold text-[var(--gi-ink)]">Цаг захиалах</span>
                  <span data-testid="step-counter" className="gi-mu text-right text-[13px] font-bold">
                    Алхам {index + 1}/{STEPS.length}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Захиалгын явц"
                  aria-valuemin={1}
                  aria-valuemax={STEPS.length}
                  aria-valuenow={index + 1}
                  className="gi-progress"
                >
                  <div style={{ width: `${((index + 1) / STEPS.length) * 100}%` }} />
                </div>
              </div>
            )}
            <div className="flex flex-col gap-5 px-6 pt-5 pb-7">
              {loadError && <Alert>{loadError}</Alert>}
              {!options && !loadError && (
                <p role="status" className="flex items-center justify-center gap-3 py-8 font-bold">
                  <span className="spinner" aria-hidden />
                  Ачаалж байна…
                </p>
              )}
              {options && step !== 'done' && (
                <>
                  {step !== 'confirm' && index > 0 && (
                    <div className="flex flex-wrap gap-2" aria-label="Таны сонголт">
                      {ANSWER_STEPS.slice(0, index).map((s) => {
                        const text = answerText(s, draft, options);
                        return text ? (
                          <button
                            key={s}
                            type="button"
                            title={`${STEP_LABELS[s]} засах`}
                            onClick={() => go(s)}
                            className="gi-answer"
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
                    <NearestSlotButton
                      draft={draft}
                      onFound={(date, slot) => answer('time', { ...chooseDate(draft, date), slot })}
                    />
                  )}
                  {step === 'date' && (
                    <DateStep
                      options={options}
                      draft={draft}
                      onPick={(date) => answer('date', chooseDate(draft, date))}
                    />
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
                          <button key={s} type="button" onClick={() => go(s)} className="gi-choice">
                            <dt className="gi-mu text-[13px] font-bold">{STEP_LABELS[s]}</dt>
                            <dd className="flex-1 text-right text-[15px] font-extrabold">
                              {answerText(s, draft, options)}
                            </dd>
                            <span aria-hidden className="text-[12.5px] font-bold text-[var(--gi-accent-text)]">
                              Засах
                            </span>
                          </button>
                        ))}
                      </dl>
                      <p className="gi-mu text-sm">{CONFIRM_NOTE}</p>
                      {sendError && <Alert>{sendError}</Alert>}
                      <PrimaryButton onClick={send} disabled={sending}>
                        {sending ? 'Илгээж байна…' : 'Захиалга илгээх'}
                      </PrimaryButton>
                    </div>
                  )}
                </>
              )}
              {step === 'done' && (
                <BookingDone
                  clinic={clinic}
                  draft={draft}
                  branch={branch}
                  service={options?.services.find((x) => x.id === draft.serviceId)}
                  appointmentId={appointmentId}
                />
              )}
            </div>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
