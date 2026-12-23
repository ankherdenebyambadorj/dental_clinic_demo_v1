import { useState } from 'react';
import type { Slot } from '../booking/flow';
import { bookHref } from '../booking/prefill';
import { useLang, useT } from './i18n';
import { Icon, IconBox, serviceIcon } from './Icons';
import { hoursLines } from './pages';
import { NotFoundPage } from './ContactPage';
import { Portrait } from './SiteCards';
import { FaqList } from './SiteExtras';
import { Eyebrow, Loading } from './SiteFrame';
import { openDays, WeekColumns } from './SlotPicker';
import { dayLabel } from '../../lib/format';
import { ToothArt } from './ToothArt';
import { priceFrom } from './nearest';
import type { SiteData } from './useSiteData';

/** /services/<id>: design page 6 (tablet 20, phone 35). */
export function ServicePage({ id, data }: { id: string; data: SiteData }) {
  const t = useT();
  const { lang } = useLang();
  const o = data.options;
  if (!o) return <Loading error={data.error} />;
  const index = o.services.findIndex((s) => s.id === id);
  const service = o.services[index];
  if (!service) return <NotFoundPage />;
  return (
    <>
      <section className="s-wrap s-hero">
        <nav className="s-crumbs" aria-label={t('Хуудасны зам')}>
          <a href="/services">{t('Үйлчилгээ')}</a>
          <span aria-hidden>›</span>
          <span aria-current="page">{service.name}</span>
        </nav>
        <div className="s-split" style={{ alignItems: 'start', marginTop: 16 }}>
          <div>
            <Eyebrow>{t('Үйлчилгээ')}</Eyebrow>
            <h1 className="s-h1">{service.name}</h1>
            <div className="s-row" style={{ flexWrap: 'wrap', marginTop: 20 }}>
              <span className="s-chip" style={{ cursor: 'default' }}>
                <Icon name="clock" size={16} />
                &nbsp;{service.minutes} {t('минут')}
              </span>
              <span className="s-chip" style={{ cursor: 'default' }} data-testid="service-price">
                <Icon name="list" size={16} />
                &nbsp;{priceFrom(service.price, lang)}
              </span>
            </div>
            <div className="s-row" style={{ flexWrap: 'wrap', marginTop: 28 }}>
              <a href={bookHref({ service: service.id })} className="s-btn">
                {t('Энэ үйлчилгээгээр захиалах')} <Icon name="right" size={18} />
              </a>
              <a href="/contact" className="s-btn2">
                {t('Асуулт асуух')}
              </a>
            </div>
            <p className="s-small s-mu" style={{ marginTop: 14 }}>
              {t('Эцсийн үнийг эмч үзлэгийн дараа тодорхойлно.')}
            </p>
          </div>
          <div style={{ display: 'grid', gap: 20 }}>
            <div className="s-stage" style={{ minHeight: 280, display: 'grid', placeItems: 'center' }} aria-hidden>
              <ToothArt leaf={false} size={240} />
              <span className="s-float" style={{ left: 16, top: 16 }}>
                <IconBox name={serviceIcon(service.name, index)} size="sm" />
                <span className="s-b s-small">{service.name}</span>
              </span>
            </div>
            <div className="s-card s-pad">
              <h2 className="s-h3" style={{ marginBottom: 14 }}>
                {t('Түгээмэл асуулт')}
              </h2>
              <FaqList limit={3} emptyText={t('Асуух зүйлээ ресепшнээс асуугаарай.')} />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

/** /dentists/<id>: design page 7 (tablet 21, phone 36) with this week's real free times. */
export function DoctorPage({ id, data }: { id: string; data: SiteData }) {
  const t = useT();
  const { lang } = useLang();
  const o = data.options;
  const doctor = o?.doctors.find((d) => d.id === id) ?? null;
  const branch = o?.branches.find((b) => b.id === doctor?.branchId) ?? null;
  const service = o?.services[0] ?? null;
  const days = branch ? openDays(branch.hours, 5) : [];
  const [pick, setPick] = useState<{ day: string; slot: Slot } | null>(null);
  if (!o) return <Loading error={data.error} />;
  if (!doctor) return <NotFoundPage />;
  const hours = branch ? hoursLines(branch.hours, lang) : [];
  return (
    <section className="s-wrap s-hero">
      <nav className="s-crumbs" aria-label={t('Хуудасны зам')}>
        <a href="/dentists">{t('Эмч нар')}</a>
        <span aria-hidden>›</span>
        <span aria-current="page">{doctor.fullName}</span>
      </nav>
      <div className="s-side s-side-wide" style={{ marginTop: 16 }}>
        <aside className="s-card s-pad" style={{ display: 'grid', gap: 14 }}>
          <div style={{ aspectRatio: '1 / 0.9' }}>
            <Portrait src={doctor.photoUrl} alt={`${doctor.fullName} ${t('эмч')}`} fill />
          </div>
          <div>
            <h1 className="s-h3" style={{ fontSize: 24 }}>
              {doctor.fullName}
            </h1>
            {doctor.qualifications && <p className="s-small s-mu">{doctor.qualifications}</p>}
          </div>
          {doctor.experienceYears !== null && doctor.experienceYears > 0 && (
            <div className="s-soft" style={{ padding: 14 }}>
              <div className="s-b" style={{ fontSize: 24, color: 'var(--s-link)' }}>
                {doctor.experienceYears}
              </div>
              <div className="s-tiny s-mu">{t('жил туршлага')}</div>
            </div>
          )}
          <div className="s-small" style={{ display: 'grid', gap: 6 }}>
            {hours.map((h) => (
              <span key={h} className="s-row" style={{ gap: 8 }}>
                <Icon name="calendar" size={16} />
                {h}
              </span>
            ))}
            {branch && (
              <span className="s-row" style={{ gap: 8 }}>
                <Icon name="pin" size={16} />
                {branch.name}
              </span>
            )}
          </div>
          <a href={bookHref({ doctor: doctor.id })} className="s-btn s-btn-block">
            {t('Цаг авах')} <Icon name="right" size={18} />
          </a>
        </aside>
        <div style={{ display: 'grid', gap: 24 }}>
          {doctor.qualifications && (
            <div>
              <h2 className="s-h3">{t('Танилцуулга')}</h2>
              <p className="s-mu" style={{ marginTop: 8 }}>
                {doctor.qualifications}
              </p>
            </div>
          )}
          <div className="s-card s-pad-lg" data-testid="doctor-week">
            <div className="s-between" style={{ alignItems: 'center' }}>
              <h2 className="s-h3">{t('Энэ 7 хоногийн сул цаг')}</h2>
              {days.length > 0 && (
                <span className="s-tiny s-mu">
                  {dayLabel(days[0])} – {dayLabel(days[days.length - 1])}
                </span>
              )}
            </div>
            {service && (
              <p className="s-tiny s-mu" style={{ marginTop: 4 }}>
                {service.name} · {service.minutes} {t('мин')}
              </p>
            )}
            <div style={{ marginTop: 16 }}>
              {branch && service ? (
                <WeekColumns
                  base={{ branchId: branch.id, serviceId: service.id, doctorId: doctor.id }}
                  days={days}
                  value={pick?.slot.startsAt ?? null}
                  onPick={(day, slot) => setPick({ day, slot })}
                />
              ) : (
                <p className="s-small s-mu">{t('Ресепшнээс лавлана уу')}</p>
              )}
            </div>
            <div className="s-between" style={{ marginTop: 22, alignItems: 'center' }}>
              <a href={bookHref({ doctor: doctor.id, service: service?.id, date: pick?.day })} className="s-btn">
                {t('Цаг сонгоод үргэлжлүүлэх')} <Icon name="right" size={18} />
              </a>
              <a href={bookHref({ doctor: doctor.id })} className="s-link s-small">
                {t('Бүх сул цагийг харах')} <Icon name="right" size={16} />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
