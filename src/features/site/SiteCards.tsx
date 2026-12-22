import { useState, type CSSProperties } from 'react';
import { formatMoney } from '../booking/format';
import type { BookingOptions, Doctor, Service } from '../booking/flow';
import { useLang, useT } from './i18n';
import { Icon, IconTile, serviceIcon } from './Icons';
import { bookHref } from '../booking/prefill';
import { fromPriceText, nearestText } from './nearest';
import { cssVars } from './SiteFrame';

/** Illustrations of the clinic rooms. Demo pictures: a clinic replaces them in public/media/site/. */
export const ROOM_PHOTOS = {
  reception: { src: '/media/site/reception.jpg', label: 'Угтах ресепшн' },
  waiting: { src: '/media/site/waiting-room.jpg', label: 'Хүлээлгийн өрөө' },
  kids: { src: '/media/site/kids-corner.jpg', label: 'Хүүхдийн булан' },
  treatment: { src: '/media/site/treatment-room.jpg', label: 'Эмчилгээний өрөө' },
  xray: { src: '/media/site/xray-room.jpg', label: 'Рентген өрөө' },
  sterile: { src: '/media/site/sterilization.jpg', label: 'Ариутгалын хэсэг' },
} as const;

export function Photo(props: { src: string; label: string; className?: string; style?: CSSProperties }) {
  const t = useT();
  return (
    <div className={`gi-zoom gi-photo ${props.className ?? ''}`} style={{ borderRadius: 28, ...props.style }}>
      <img src={props.src} alt={t(props.label)} loading="lazy" />
      <span className="gi-cap">
        <i />
        {t(props.label)}
      </span>
    </div>
  );
}

export function Loading({ error }: { error: string | null }) {
  const t = useT();
  if (error)
    return (
      <p
        role="alert"
        className="gi-glass"
        style={{ padding: '18px 24px', color: 'var(--gi-alert-text)', fontWeight: 700 }}
      >
        {error}
      </p>
    );
  return (
    <p role="status" className="gi-mu" style={{ fontWeight: 700 }}>
      {t('Ачаалж байна…')}
    </p>
  );
}

export function priceText(price: number, lang: 'mn' | 'en' = 'mn'): string {
  if (price > 0) return formatMoney(price);
  return lang === 'en' ? 'Free' : 'Үнэгүй';
}

export function ServiceCard({ service, index }: { service: Service; index: number }) {
  const t = useT();
  const { lang } = useLang();
  return (
    <div
      className="gi-glass gi-card gi-pop"
      data-testid="site-service"
      style={{
        ...cssVars({ '--i': index % 3 }),
        padding: 'calc(28px*var(--cs))',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        borderRadius: 26,
      }}
    >
      <IconTile name={serviceIcon(service.name, index)} />
      <h3 style={{ fontSize: 21, fontWeight: 800, lineHeight: 1.25 }}>{service.name}</h3>
      <div style={{ marginTop: 'auto', paddingTop: 16, borderTop: '1px solid var(--gi-rule)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontWeight: 800, fontSize: 17, color: 'var(--gi-ink)' }} data-testid="service-price">
            {fromPriceText(service.price, lang)}
          </span>
          <span className="gi-mu" style={{ fontSize: 14 }}>
            ~{service.minutes} {t('мин')}
          </span>
        </div>
        <a
          href={bookHref({ service: service.id })}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            marginTop: 12,
            fontWeight: 700,
            fontSize: 15,
            color: 'var(--gi-accent-text)',
          }}
        >
          {t('Цаг захиалах')}
          <Icon name="right" size={18} />
        </a>
      </div>
    </div>
  );
}

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(-2)
      .map((w) => w.charAt(0))
      .join('')
      .toUpperCase() || '?'
  );
}

export function DoctorCard(props: { doctor: Doctor; options: BookingOptions; index: number; nearest?: string }) {
  const { doctor } = props;
  const branch = props.options.branches.find((b) => b.id === doctor.branchId);
  const t = useT();
  const { lang } = useLang();
  return (
    <div
      className="gi-glass gi-card gi-pop"
      data-testid="site-doctor"
      style={{ ...cssVars({ '--i': props.index % 3 }), padding: 14 }}
    >
      <div className="gi-zoom" style={{ aspectRatio: '4 / 5', borderRadius: 20 }}>
        {doctor.photoUrl ? (
          <img src={doctor.photoUrl} alt={`${doctor.fullName} ${t('эмч')}`} style={{ objectPosition: '50% 14%' }} />
        ) : (
          <div
            aria-hidden
            style={{
              width: '100%',
              height: '100%',
              display: 'grid',
              placeItems: 'center',
              background: 'var(--gi-soft)',
              color: 'var(--gi-accent-text)',
              fontSize: 72,
              fontWeight: 800,
            }}
          >
            {initials(doctor.fullName)}
          </div>
        )}
      </div>
      <div style={{ padding: '20px 14px 12px' }}>
        <h3 style={{ fontSize: 21, fontWeight: 800 }}>{doctor.fullName}</h3>
        {doctor.qualifications && (
          <p className="gi-mu" style={{ marginTop: 6, fontSize: 14.5 }} data-testid="doctor-qualifications">
            {doctor.qualifications}
          </p>
        )}
        {doctor.experienceYears !== null && doctor.experienceYears > 0 && (
          <p style={{ marginTop: 4, fontSize: 14, fontWeight: 700, color: 'var(--gi-accent-text)' }}>
            {doctor.experienceYears} {t('жилийн туршлагатай')}
          </p>
        )}
        {props.nearest && (
          <p
            style={{ marginTop: 10, fontSize: 14.5, fontWeight: 700, color: 'var(--gi-ok-text)' }}
            data-testid="doctor-nearest"
          >
            {t('Ойрын сул цаг:')} {nearestText(props.nearest, undefined, lang)}
          </p>
        )}
        <div
          style={{
            marginTop: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          {branch && (
            <span
              style={{
                padding: '6px 14px',
                borderRadius: 999,
                background: 'rgba(63,114,175,.12)',
                color: 'var(--gi-ink)',
                fontWeight: 600,
                fontSize: 14,
              }}
            >
              {branch.name}
            </span>
          )}
          <a
            href={bookHref({ doctor: doctor.id })}
            style={{ fontWeight: 700, fontSize: 15, color: 'var(--gi-accent-text)' }}
          >
            {t('Цаг авах')}
          </a>
        </div>
      </div>
    </div>
  );
}

/** Before and after pictures; the line moves with the slider. `example` marks sample pictures. */
export function CompareSlider(props: { before: string; after: string; label: string; example?: boolean }) {
  const { before, after, label, example = true } = props;
  const [pos, setPos] = useState(50);
  const t = useT();
  const img = {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
  } as const;
  return (
    <div style={{ position: 'relative', aspectRatio: '4 / 3', borderRadius: 22, overflow: 'hidden' }}>
      <img src={after} alt={`${label}: ${t('дараа')}`} style={img} loading="lazy" />
      <img
        src={before}
        alt={`${label}: ${t('өмнө')}`}
        style={{ ...img, clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        loading="lazy"
      />
      <span className="gi-cap" style={{ pointerEvents: 'none' }}>
        <i style={{ background: '#B58A52', boxShadow: '0 0 0 4px rgba(181,138,82,.25)' }} />
        {t('Өмнө')}
      </span>
      <span className="gi-cap" style={{ left: 'auto', right: 16, pointerEvents: 'none' }}>
        <i />
        {t('Дараа')}
      </span>
      {example && (
        <span
          className="gi-glass"
          style={{
            position: 'absolute',
            left: 18,
            top: 18,
            padding: '8px 16px',
            borderRadius: 999,
            fontWeight: 700,
            fontSize: 14,
            color: 'var(--gi-ink)',
            pointerEvents: 'none',
          }}
        >
          {t('Жишээ зураг')}
        </span>
      )}
      <input
        type="range"
        className="gi-range"
        min={0}
        max={100}
        step={1}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        aria-label={t('Өмнө ба дараах зургийг харьцуулах')}
      />
      <div
        className="gi-handle"
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: `${pos}%`,
          width: 3,
          marginLeft: -1.5,
          background: 'var(--gi-card)',
          boxShadow: '0 0 24px rgba(37,99,235,.6)',
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: 52,
            height: 52,
            margin: '-26px 0 0 -26px',
            borderRadius: '50%',
            background: 'var(--gi-card)',
            display: 'grid',
            placeItems: 'center',
            color: 'var(--gi-accent-text)',
            boxShadow: '0 14px 30px -10px rgba(17,45,78,.5)',
          }}
        >
          <Icon name="arrows" />
        </span>
      </div>
    </div>
  );
}
