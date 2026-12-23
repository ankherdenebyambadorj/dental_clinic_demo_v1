import type { Clinic } from '../clinic/useClinic';
import { Icon, IconBox } from '../site/Icons';
import type { BookingOptions, Draft } from './flow';
import { donePhoneText, formatDate, weekdayName } from './format';
import { downloadIcs, icsEvent } from './ics';
import { doctorName } from './InfoSteps';

/** Design page 12 (26, 41): "Таны цаг баталгаажлаа!" with the details and three ways on. */
export function BookingDone(props: {
  clinic: Clinic;
  draft: Draft;
  options: BookingOptions;
  appointmentId: string | null;
}) {
  const { draft, clinic, options } = props;
  const branch = options.branches.find((b) => b.id === draft.branchId);
  const service = options.services.find((s) => s.id === draft.serviceId);
  const addToCalendar = () => {
    if (!draft.slot || !service) return;
    downloadIcs(
      icsEvent({
        uid: `${props.appointmentId ?? draft.slot.startsAt}@${window.location.host}`,
        startsAt: draft.slot.startsAt,
        minutes: service.minutes,
        title: `${clinic.name}: ${service.name}`,
        location: branch?.address || clinic.address,
        now: new Date(),
      }),
    );
  };
  const address = branch?.address || clinic.address;
  return (
    <section className="s-wrap s-hero" style={{ display: 'grid', placeItems: 'center' }}>
      <div className="s-card s-pad-lg s-done-card" data-testid="booking-done">
        <span className="s-done-mark" aria-hidden>
          <Icon name="check" size={40} />
        </span>
        <h1 className="s-h2" style={{ marginTop: 18, textAlign: 'center' }}>
          Таны цаг баталгаажлаа!
        </h1>
        <p data-testid="done-phone" className="s-small s-mu" style={{ textAlign: 'center' }}>
          {donePhoneText(branch?.phone ?? null, clinic.phone)}
        </p>
        <div className="s-soft" style={{ display: 'grid', gap: 12, padding: 18, marginTop: 20 }}>
          {draft.date && draft.slot && (
            <span className="s-row s-small s-b">
              <IconBox name="calendar" size="sm" />
              {formatDate(draft.date)}, {weekdayName(draft.date)} · {draft.slot.time}
            </span>
          )}
          {service && (
            <span className="s-row s-small">
              <IconBox name="tooth" size="sm" />
              {service.name} · {service.minutes} мин
            </span>
          )}
          <span className="s-row s-small">
            <IconBox name="user" size="sm" />
            {doctorName(draft, options)}
          </span>
          {(branch || address) && (
            <span className="s-row s-small">
              <IconBox name="pin" size="sm" />
              {[options.branches.length > 1 ? branch?.name : null, address].filter(Boolean).join(' · ')}
            </span>
          )}
        </div>
        <div className="s-grid s-g2" style={{ marginTop: 20 }}>
          {draft.slot && service && (
            <button type="button" className="s-btn2" onClick={addToCalendar}>
              Хуанлид нэмэх
            </button>
          )}
          <a href="/app" className="s-btn">
            Миний цагууд <Icon name="right" size={18} />
          </a>
        </div>
        <a href={clinic.siteUrl ?? '/'} className="s-link s-small" style={{ marginTop: 16, justifyContent: 'center' }}>
          Нүүр хуудас руу буцах
        </a>
      </div>
    </section>
  );
}
