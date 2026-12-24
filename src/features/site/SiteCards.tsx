import { useState } from 'react';
import type { BookingOptions, Doctor, Service } from '../booking/flow';
import { bookHref } from '../booking/prefill';
import { useLang, useT } from './i18n';
import { Icon, IconBox, serviceIcon } from './Icons';
import { nearestText, priceFrom } from './nearest';

/** Room pictures shipped with the app; a clinic replaces them in public/media/site/ or uploads its own. */
export const ROOM_PHOTOS = {
  reception: { src: '/media/site/reception.jpg', label: 'Угтах ресепшн' },
  waiting: { src: '/media/site/waiting-room.jpg', label: 'Хүлээлгийн өрөө' },
  kids: { src: '/media/site/kids-corner.jpg', label: 'Хүүхдийн булан' },
  treatment: { src: '/media/site/treatment-room.jpg', label: 'Эмчилгээний өрөө' },
} as const;

/** "Үйлчилгээ" card: icon, name, starting price, length and a link to the service page. */
export function ServiceCard({ service, index }: { service: Service; index: number }) {
  const t = useT();
  const { lang } = useLang();
  return (
    <article className="s-card s-service" data-testid="site-service">
      <IconBox name={serviceIcon(service.name, index)} size="lg" />
      <h3 className="s-h3">
        <a href={`/services/${service.id}`}>{service.name}</a>
      </h3>
      <div className="s-service-foot">
        <div>
          <div className="s-tiny s-mu">{t('Үнэ')}</div>
          <div className="s-b" style={{ color: 'var(--s-link)' }} data-testid="service-price">
            {priceFrom(service.price, lang)}
          </div>
        </div>
        <span className="s-row s-small s-mu" style={{ gap: 6 }}>
          <Icon name="clock" size={16} />
          {service.minutes} {t('мин')}
          <a
            className="s-round-go"
            href={bookHref({ service: service.id })}
            aria-label={`${service.name}: ${t('Захиалах')}`}
          >
            <Icon name="right" size={18} />
          </a>
        </span>
      </div>
    </article>
  );
}

/** A photo, or the person mark on a pale tile when there is none. */
export function Portrait({ src, alt, fill = false }: { src: string | null; alt: string; fill?: boolean }) {
  return (
    <div className="s-photo" style={fill ? { height: '100%' } : undefined}>
      {src ? (
        <img src={src} alt={alt} style={{ objectPosition: '50% 18%' }} />
      ) : (
        <svg viewBox="0 0 24 24" width="38%" height="38%" fill="currentColor" aria-hidden opacity={0.45}>
          <circle cx="12" cy="8" r="4.2" />
          <path d="M3.5 21c.9-4.6 4.3-7 8.5-7s7.6 2.4 8.5 7z" />
        </svg>
      )}
    </div>
  );
}

/** "Манай эмч нар" card: photo, name, speciality, experience and "Цаг авах". */
export function DoctorCard(props: { doctor: Doctor; options: BookingOptions; nearest?: string; row?: boolean }) {
  const { doctor } = props;
  const branch = props.options.branches.find((b) => b.id === doctor.branchId);
  const t = useT();
  const { lang } = useLang();
  return (
    <article className={props.row ? 's-card s-doctor s-doctor-row' : 's-card s-doctor'} data-testid="site-doctor">
      <a href={`/dentists/${doctor.id}`} tabIndex={-1} aria-hidden>
        <Portrait src={doctor.photoUrl} alt="" />
      </a>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, padding: '4px 6px 0' }}>
        <h3 className="s-h3" style={{ fontSize: 18 }}>
          <a href={`/dentists/${doctor.id}`}>{doctor.fullName}</a>
        </h3>
        {doctor.qualifications && (
          <p className="s-small s-mu" data-testid="doctor-qualifications">
            {doctor.qualifications}
          </p>
        )}
        {doctor.experienceYears !== null && doctor.experienceYears > 0 && (
          <p className="s-row s-small s-b" style={{ gap: 6 }}>
            <Icon name="clock" size={16} />
            {doctor.experienceYears} {t('жил туршлага')}
          </p>
        )}
        {branch && props.options.branches.length > 1 && <p className="s-tiny s-mu">{branch.name}</p>}
        {props.nearest && (
          <p className="s-tiny s-b" style={{ color: 'var(--s-ok-text)' }} data-testid="doctor-nearest">
            {t('Сул цаг:')} {nearestText(props.nearest, undefined, lang)}
          </p>
        )}
        <a href={bookHref({ doctor: doctor.id })} className="s-btn3 s-btn-sm" style={{ marginTop: 6 }}>
          {t('Цаг авах')} <Icon name="right" size={16} />
        </a>
      </div>
    </article>
  );
}

/** Before and after pictures with a slider. `example` marks the sample pictures. */
export function CompareSlider(props: { before: string; after: string; label: string; example?: boolean }) {
  const { before, after, label, example = true } = props;
  const [pos, setPos] = useState(50);
  const t = useT();
  const img = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' } as const;
  return (
    <div className="s-photo" style={{ aspectRatio: '4 / 3' }}>
      <img src={after} alt={`${label}: ${t('дараа')}`} style={img} loading="lazy" />
      <img
        src={before}
        alt={`${label}: ${t('өмнө')}`}
        style={{ ...img, clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        loading="lazy"
      />
      <span className="s-tag" style={{ position: 'absolute', left: 12, bottom: 12 }}>
        {t('Өмнө')}
      </span>
      <span className="s-tag" style={{ position: 'absolute', right: 12, bottom: 12 }}>
        {t('Дараа')}
      </span>
      {example && (
        <span className="s-tag" style={{ position: 'absolute', left: 12, top: 12 }}>
          {t('Жишээ зураг')}
        </span>
      )}
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        aria-label={t('Өмнө ба дараах зургийг харьцуулах')}
        style={{ position: 'absolute', left: 12, right: 12, bottom: 48, width: 'calc(100% - 24px)' }}
      />
    </div>
  );
}

/** A picture with a short caption, or the image mark and caption when the file is missing. */
export function Picture({ src, label, tall = false }: { src: string | null; label: string; tall?: boolean }) {
  const t = useT();
  return (
    <figure className="s-photo" style={{ minHeight: tall ? 300 : 140, height: '100%', margin: 0 }}>
      {src ? <img src={src} alt={t(label)} loading="lazy" /> : <Icon name="image" size={40} />}
    </figure>
  );
}
