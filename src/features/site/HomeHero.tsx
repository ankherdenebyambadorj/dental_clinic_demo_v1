import type { CSSProperties } from 'react';
import type { Clinic } from '../clinic/useClinic';
import { useT } from './i18n';
import { IconTile, type IconName } from './Icons';
import { BOOK_URL, cssVars, Section } from './SiteFrame';

const HEADLINE = 'Инээмсэглэлдээ итгэлтэй байх тань эндээс эхэлнэ';

export function Hero({ clinic }: { clinic: Clinic }) {
  const t = useT();
  const headline = t(HEADLINE);
  const words = headline.split(' ');
  return (
    <Section top={48} bottom={56}>
      <div
        className="gi-g gi-g12"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(12,minmax(0,1fr))', gap: 24, alignItems: 'center' }}
      >
        <div className="gi-exit gi-t7" style={{ gridColumn: 'span 6' }}>
          <h1
            className="gi-h1"
            style={{ fontSize: 62, lineHeight: 1.1, fontWeight: 800, letterSpacing: '-0.025em' }}
            aria-label={headline}
          >
            {words.map((w, i) => (
              <span key={`${w}-${i}`} aria-hidden>
                <span className="gi-wm">
                  <span className="gi-w" style={cssVars({ '--i': i })}>
                    {w}
                  </span>
                </span>{' '}
              </span>
            ))}
          </h1>
          <p
            className="gi-rise gi-mu gi-lead"
            style={{ ...cssVars({ '--d': '.7s' }), marginTop: 26, fontSize: 20, maxWidth: 500 }}
          >
            {t('Орчин үеийн тоног төхөөрөмж, туршлагатай эмч нар, цагийн дагуу тайван үйлчилгээ.')}
          </p>
          <div
            className="gi-rise"
            style={{ ...cssVars({ '--d': '.85s' }), marginTop: 36, display: 'flex', flexWrap: 'wrap', gap: 14 }}
          >
            <a className="gi-btn" href={BOOK_URL}>
              {t('Цаг захиалах')}
            </a>
            <a className="gi-ghost" href="/services">
              {t('Үйлчилгээ үзэх')}
            </a>
          </div>
        </div>
        <ToothStage phone={clinic.phone} />
      </div>
    </Section>
  );
}

function ToothStage({ phone }: { phone: string | null }) {
  const t = useT();
  return (
    <div
      className="gi-stage gi-up"
      aria-hidden
      style={{ ...cssVars({ '--py': '-48px' }), gridColumn: 'span 6', position: 'relative', height: 600 }}
    >
      <div
        className="gi-spin"
        style={{
          position: 'absolute',
          left: 24,
          top: 30,
          width: 540,
          height: 540,
          borderRadius: '50%',
          border: '1.5px dashed rgba(63,114,175,.4)',
        }}
      />
      <div
        className="gi-glass"
        style={{
          position: 'absolute',
          left: 64,
          top: 70,
          width: 460,
          height: 460,
          borderRadius: '50%',
          background:
            'radial-gradient(circle at 35% 28%,rgba(255,255,255,.95),rgba(230,224,255,.7) 55%,rgba(187,225,250,.75))',
        }}
      />
      <div
        className="gi-glow"
        style={{
          position: 'absolute',
          left: 124,
          top: 150,
          width: 340,
          height: 340,
          borderRadius: '50%',
          background: 'var(--gi-accent)',
          filter: 'blur(90px)',
          opacity: 0.5,
        }}
      />
      <div
        className="gi-float"
        style={{
          position: 'absolute',
          left: 149,
          top: 126,
          width: 290,
          height: 338,
          filter: 'drop-shadow(0 40px 40px rgba(63,72,175,.38))',
        }}
      >
        <svg viewBox="0 0 240 280" width="290" height="338">
          <defs>
            <linearGradient id="gtA" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#FFFFFF" />
              <stop offset=".58" stopColor="#E6E0FF" />
              <stop offset="1" stopColor="#BBE1FA" />
            </linearGradient>
            <linearGradient id="gtB" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity=".95" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M120 24c-28-18-78-10-92 30-12 34 6 62 14 94 8 34 8 92 36 92 22 0 18-52 42-52s20 52 42 52c28 0 28-58 36-92 8-32 26-60 14-94-14-40-64-48-92-30z"
            fill="url(#gtA)"
            stroke="rgba(255,255,255,.95)"
            strokeWidth="2"
          />
          <path d="M58 56c10-14 30-19 44-10" fill="none" stroke="url(#gtB)" strokeWidth="9" strokeLinecap="round" />
          <path
            d="M54 118c-3 22 1 42 6 60"
            fill="none"
            stroke="rgba(106,76,240,.2)"
            strokeWidth="7"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <FloatCard
        style={{ left: 0, top: 78 }}
        delay="-1s"
        icon="calendar"
        title={t('Онлайн захиалга')}
        text={t('Цагаа өөрөө сонгоно')}
      />
      <FloatCard style={{ right: 0, top: 268 }} delay="-3s" icon="check" title={t('Баталгаажлаа')} />
      {phone && (
        <FloatCard style={{ left: 10, bottom: 56 }} delay="-5s" icon="phone" title={phone} text={t('Ресепшн')} />
      )}
    </div>
  );
}

function FloatCard(props: { style: CSSProperties; delay: string; icon: IconName; title: string; text?: string }) {
  return (
    <div
      className="gi-glass gi-fp"
      style={{
        ...cssVars({ '--d': props.delay, '--py': '-80px' }),
        position: 'absolute',
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '14px 22px 14px 14px',
        borderRadius: 22,
        ...props.style,
      }}
    >
      <IconTile name={props.icon} size={44} />
      <span style={{ lineHeight: 1.3 }}>
        {props.text && <span style={{ display: 'block', fontSize: 13, color: 'var(--gi-mu)' }}>{props.text}</span>}
        <span style={{ display: 'block', fontWeight: 800, fontSize: 17, color: 'var(--gi-ink)' }}>{props.title}</span>
      </span>
    </div>
  );
}

export function Marquee({ items }: { items: string[] }) {
  const pill = (m: string, key: string) => (
    <span
      key={key}
      className="gi-glass"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 12,
        padding: '14px 26px',
        borderRadius: 999,
        fontWeight: 700,
        fontSize: 17,
        color: 'var(--gi-ink)',
        whiteSpace: 'nowrap',
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--gi-accent)' }} />
      {m}
    </span>
  );
  const mask = 'linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent)';
  return (
    <section aria-hidden style={{ position: 'relative', padding: '8px 0 24px' }}>
      <div style={{ overflow: 'hidden', WebkitMaskImage: mask, maskImage: mask }}>
        <div className="gi-marq" style={{ padding: '10px 0' }}>
          {items.map((m, i) => pill(m, `a${i}`))}
          {items.map((m, i) => pill(m, `b${i}`))}
        </div>
      </div>
    </section>
  );
}
