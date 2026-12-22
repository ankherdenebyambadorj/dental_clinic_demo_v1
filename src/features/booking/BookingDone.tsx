import type { Clinic } from '../clinic/useClinic';
import { Question } from './BookingUi';
import type { Branch, Draft, Service } from './flow';
import { donePhoneText, formatDate } from './format';
import { downloadIcs, icsEvent } from './ics';

/** After sending: what was asked for, who calls back, and an "add to my calendar" file. */
export function BookingDone(props: {
  clinic: Clinic;
  draft: Draft;
  branch: Branch | undefined;
  service: Service | undefined;
  appointmentId: string | null;
}) {
  const { draft, branch, service, clinic } = props;
  const addToCalendar = () => {
    if (!draft.slot || !service) return;
    const text = icsEvent({
      uid: `${props.appointmentId ?? draft.slot.startsAt}@${window.location.host}`,
      startsAt: draft.slot.startsAt,
      minutes: service.minutes,
      title: `${clinic.name}: ${service.name}`,
      location: branch?.address || clinic.address,
      now: new Date(),
    });
    downloadIcs(text);
  };
  return (
    <div className="flex flex-col items-center gap-4 py-6 text-center" data-testid="booking-done">
      <span className="gi-ico" style={{ width: 68, height: 68, borderRadius: 24 }} aria-hidden>
        <svg className="gi-i" viewBox="0 0 24 24">
          <path d="M5 12.5l4.2 4.2L19 7" />
        </svg>
      </span>
      <Question>Таны цаг баталгаажлаа</Question>
      {draft.date && draft.slot && (
        <p className="text-lg font-extrabold text-[var(--gi-ink)]">
          {formatDate(draft.date)}, {draft.slot.time}
          {branch ? ` · ${branch.name}` : ''}
        </p>
      )}
      <p data-testid="done-phone" className="gi-mu">
        {donePhoneText(branch?.phone ?? null, clinic.phone)}
      </p>
      {draft.slot && service && (
        <button type="button" className="gi-btn" onClick={addToCalendar}>
          Календарьт нэмэх
        </button>
      )}
      <a href={clinic.siteUrl ?? '/'} className="gi-ghost">
        Нүүр хуудас руу буцах
      </a>
    </div>
  );
}
