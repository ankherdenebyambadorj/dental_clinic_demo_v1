import { useEffect, useState, type ReactNode } from 'react';
import { ApiError } from '../../lib/api';
import type { Clinic } from '../clinic/useClinic';
import { Icon } from '../site/Icons';
import { SiteShell } from '../site/SiteFrame';
import { useDoctorNearest } from '../site/useSiteMedia';
import { BookingDone } from './BookingDone';
import { fetchOptions, submitBooking, TIME_ERROR_CODES } from './bookingApi';
import { Alert, DESIGN_STEPS, DoneCard, Panel, PhoneBar, Stepper } from './BookingUi';
import { DateChoice, DoctorChoice, ServiceChoice, TimeChoice } from './ChoiceSteps';
import {
  chooseBranch,
  chooseDate,
  chooseDoctor,
  chooseService,
  EMPTY_DRAFT,
  nextStep,
  type BookingOptions,
  type Draft,
  type Step,
} from './flow';
import { formatDate } from './format';
import { ConfirmList, doctorName, InfoForm, NearestSlotButton } from './InfoSteps';
import { prefillFromQuery } from './prefill';

/** The Canva step (0–5) an internal step belongs to. */
const DESIGN_INDEX: Record<Step, number> = {
  branch: 0,
  service: 0,
  doctor: 1,
  date: 2,
  time: 3,
  name: 4,
  phone: 4,
  confirm: 5,
  done: 5,
};
const FIRST_STEP: Step[] = ['service', 'doctor', 'date', 'time', 'name', 'confirm'];
const TITLES = [
  'Үйлчилгээ сонгох',
  'Эмч сонгох',
  'Өдөр сонгох',
  'Цаг сонгох',
  'Таны мэдээлэл',
  'Шалгаад баталгаажуулах',
];
const WAIT = [
  null,
  'Эхлээд үйлчилгээгээ сонгоно уу.',
  null,
  'Эхлээд өдрөө сонгоно уу.',
  null,
  'Эхлээд нэр, утсаа бичнэ үү.',
];

function isAnswered(i: number, d: Draft): boolean {
  return [d.serviceId, d.doctorId, d.date, d.slot][i] != null;
}

/** "Шүд цэвэрлэгээ · Эмч · 2026.12.23 10:30": what is already picked, for the phone card. */
function summary(d: Draft, o: BookingOptions, upTo: number): string {
  const service = o.services.find((s) => s.id === d.serviceId);
  const parts = [service ? `${service.name} · ${service.minutes} мин` : null];
  if (upTo > 1 && d.doctorId) parts.push(doctorName(d, o));
  if (upTo > 3 && d.date && d.slot) parts.push(`${formatDate(d.date)} ${d.slot.time}`);
  return parts.filter(Boolean).join(' · ');
}

/** Public online booking: the six Canva steps, two cards side by side on wide screens, no sign-in. */
export function BookingPage({ clinic }: { clinic: Clinic }) {
  const [options, setOptions] = useState<BookingOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [step, setStep] = useState<Step>('branch');
  const [timeNotice, setTimeNotice] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [appointmentId, setAppointmentId] = useState<string | null>(null);
  const nearest = useDoctorNearest();

  useEffect(() => {
    fetchOptions()
      .then((o) => {
        // A service, doctor or day picked on the website skips those questions.
        const pre = prefillFromQuery(window.location.search, o);
        let d = pre.draft;
        if (!d.branchId && o.branches.length === 1) d = chooseBranch(d, o.branches[0].id, o);
        setDraft(d);
        setStep(d.branchId && pre.step === 'branch' ? nextStep('branch', d) : pre.step);
        setOptions(o);
      })
      .catch((e: unknown) => setLoadError(e instanceof Error ? e.message : 'Сүлжээний алдаа гарлаа.'));
  }, []);

  const go = (to: Step) => {
    setSendError(null);
    if (to !== 'time') setTimeNotice(null);
    setStep(to);
    window.scrollTo?.({ top: 0 });
  };
  const answer = (from: Step, next: Draft) => {
    setDraft(next);
    go(nextStep(from, next));
  };
  const goDesign = (i: number) => go(i === 0 && !draft.branchId ? 'branch' : FIRST_STEP[i]);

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

  const shell = (children: ReactNode) => (
    <SiteShell
      clinic={clinic}
      active={null}
      brandHref={clinic.siteUrl ?? '/'}
      stickyBook={false}
      services={options?.services ?? []}
    >
      {children}
    </SiteShell>
  );

  if (step === 'done' && options) {
    return shell(<BookingDone clinic={clinic} draft={draft} options={options} appointmentId={appointmentId} />);
  }

  const at = DESIGN_INDEX[step];
  const pair = [at - (at % 2), at - (at % 2) + 1];

  const content = (i: number, o: BookingOptions): ReactNode => {
    if (i > at) return <p className="s-small s-mu">{WAIT[i]}</p>;
    switch (i) {
      case 0:
        return (
          <ServiceChoice
            options={o}
            draft={draft}
            onBranch={(id) => {
              const next = chooseBranch(draft, id, o);
              setDraft(next);
              go(next.serviceId ? nextStep('branch', next) : 'service');
            }}
            onService={(id) => answer('service', chooseService(draft, id))}
          />
        );
      case 1:
        return (
          <DoctorChoice
            options={o}
            draft={draft}
            nearest={nearest}
            onPick={(id) => answer('doctor', chooseDoctor(draft, id))}
          />
        );
      case 2:
        return (
          <>
            <NearestSlotButton
              draft={draft}
              onFound={(date, slot) => answer('time', { ...chooseDate(draft, date), slot })}
            />
            <DateChoice options={o} draft={draft} onPick={(date) => answer('date', chooseDate(draft, date))} />
          </>
        );
      case 3:
        return <TimeChoice draft={draft} notice={timeNotice} onPick={(slot) => answer('time', { ...draft, slot })} />;
      case 4:
        return <InfoForm draft={draft} onDone={(fullName, phone) => answer('phone', { ...draft, fullName, phone })} />;
      default:
        return (
          <ConfirmList
            draft={draft}
            options={o}
            onEdit={goDesign}
            sending={sending}
            error={sendError}
            onSend={() => void send()}
          />
        );
    }
  };

  const service = options?.services.find((s) => s.id === draft.serviceId);
  const sub = (i: number) => (i === 1 && service ? `Сонгосон: ${service.name} · ${service.minutes} мин` : null);

  return shell(
    <section className="s-wrap s-book">
      <h1 className="s-h2 s-hide-phone" style={{ marginTop: 0 }}>
        Цаг захиалах
      </h1>
      <PhoneBar at={at} onBack={at > 0 ? () => goDesign(at - 1) : null} />
      <Stepper at={at} onGo={goDesign} />
      {loadError && <Alert>{loadError}</Alert>}
      {!options && !loadError && (
        <p role="status" className="s-mu">
          Ачаалж байна…
        </p>
      )}
      {options && (
        <>
          {at > 0 && (
            <DoneCard
              label={at === 1 ? `1. ${DESIGN_STEPS[0]}` : null}
              text={summary(draft, options, at)}
              onEdit={() => goDesign(0)}
            />
          )}
          <div className="s-grid s-g2 s-book-pair">
            {pair.map((i) => (
              <Panel key={i} n={i + 1} title={TITLES[i]} sub={sub(i)} current={i === at} phoneHidden={i !== at}>
                {content(i, options)}
                {at < 4 && (i === pair[1] || i === at) && (
                  <div className={`s-between s-book-nav${i === pair[1] ? '' : ' s-only-phone-flex'}`}>
                    {at > 0 ? (
                      <button type="button" className="s-btn2 s-hide-phone" onClick={() => goDesign(at - 1)}>
                        Буцах
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      className="s-btn"
                      disabled={!isAnswered(at, draft)}
                      onClick={() => go(nextStep(FIRST_STEP[at], draft))}
                    >
                      Үргэлжлүүлэх <Icon name="right" size={18} />
                    </button>
                  </div>
                )}
              </Panel>
            ))}
          </div>
        </>
      )}
    </section>,
  );
}
