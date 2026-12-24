import type { Clinic } from '../clinic/useClinic';
import type { BookingOptions } from '../booking/flow';
import { useLang, useT } from './i18n';
import { Icon, IconBox, type IconName } from './Icons';
import { nearestText } from './nearest';
import { BOOK_URL, telHref } from './SiteFrame';
import { ToothArt } from './ToothArt';

/** The earliest free time of any doctor, and that doctor. */
export function earliest(options: BookingOptions | null, nearest: Map<string, string>) {
  let best: { doctorId: string; startsAt: string } | null = null;
  for (const [doctorId, startsAt] of nearest) if (!best || startsAt < best.startsAt) best = { doctorId, startsAt };
  const doctor = options?.doctors.find((d) => d.id === best?.doctorId) ?? null;
  return best ? { startsAt: best.startsAt, doctor } : null;
}

/** Design page 1 (16, 30): heading, two buttons, three checks and the tooth stage. */
export function Hero(props: { clinic: Clinic; options: BookingOptions | null; nearest: Map<string, string> }) {
  const t = useT();
  const { lang } = useLang();
  const next = earliest(props.options, props.nearest);
  return (
    <section className="s-wrap s-hero">
      <div className="s-split">
        <div>
          <span className="s-eyebrow s-eyebrow-white">
            <span className="s-dot" />
            {t('Онлайн цаг захиалга · 24/7')}
          </span>
          <h1 className="s-h1" aria-label={t('Эрүүл шүд, гэрэлтэй инээмсэглэл')}>
            <span aria-hidden>
              {t('Эрүүл шүд,')}
              <br />
              <em>{t('гэрэлтэй')}</em>
              <br />
              {t('инээмсэглэл')}
            </span>
          </h1>
          <p className="s-lead">
            {t('Үйлчилгээ, эмч, цагаа сонгоод нэг минутад захиалаарай. Урьдчилж төлөх шаардлагагүй.')}
          </p>
          <div className="s-row s-hero-btns" style={{ flexWrap: 'wrap', marginTop: 28 }}>
            <a href={BOOK_URL} className="s-btn">
              {t('Цаг захиалах')} <Icon name="right" size={18} />
            </a>
            <a href="/services" className="s-btn2">
              {t('Үйлчилгээ үзэх')}
            </a>
          </div>
          <div className="s-checks s-hide-phone">
            {['Шууд баталгаажна', 'Зөвхөн сул цаг', 'Утсаараа нэвтэрнэ'].map((c) => (
              <span key={c}>
                <Icon name="check" size={16} />
                {t(c)}
              </span>
            ))}
          </div>
        </div>
        <div className="s-stage" aria-hidden>
          <div
            className="s-hero-art"
            style={{ display: 'grid', placeItems: 'center', minHeight: 440, padding: '40px 20px' }}
          >
            <ToothArt />
          </div>
          {next && (
            <div className="s-float" style={{ left: 16, top: 56 }} data-testid="hero-nearest">
              <IconBox name="calendar" size="sm" />
              <div>
                <div className="s-tiny s-mu">{t('Дараагийн сул цаг')}</div>
                <div className="s-b">{nearestText(next.startsAt, undefined, lang)}</div>
              </div>
            </div>
          )}
          <div className="s-float" style={{ right: 20, top: 20, padding: 10 }}>
            <IconBox name="shield" size="sm" />
          </div>
          {next?.doctor && (
            <div className="s-float" style={{ right: 16, bottom: 24 }}>
              <span className="s-avatar">
                <Icon name="user" size={18} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="s-b s-small">{next.doctor.fullName}</div>
                {next.doctor.qualifications && <div className="s-tiny s-mu">{next.doctor.qualifications}</div>}
              </div>
            </div>
          )}
        </div>
      </div>
      <QuickTiles phone={props.clinic.phone} />
    </section>
  );
}

function QuickTiles({ phone }: { phone: string | null }) {
  const t = useT();
  const tiles: { icon: IconName; title: string; text: string; href: string }[] = [
    { icon: 'calendar', title: 'Цаг захиалах', text: 'Сул цагаа сонгох', href: BOOK_URL },
    { icon: 'user', title: 'Эмч сонгох', text: 'Эмч нарын хуваарь', href: '/dentists' },
    { icon: 'list', title: 'Үйлчилгээ, үнэ', text: 'Үнийн жагсаалт', href: '/pricing' },
  ];
  return (
    <div className="s-grid s-g4 s-tiles" style={{ marginTop: 40 }}>
      {tiles.map((x) => (
        <a key={x.title} href={x.href} className="s-card s-tile">
          <IconBox name={x.icon} />
          <span style={{ minWidth: 0 }}>
            <span className="s-b" style={{ display: 'block' }}>
              {t(x.title)}
            </span>
            <span className="s-small s-mu">{t(x.text)}</span>
          </span>
          <span className="s-tile-go">
            <Icon name="right" size={18} />
          </span>
        </a>
      ))}
      <a href={phone ? telHref(phone) : '/contact'} className="s-card s-tile">
        <IconBox name="phone" />
        <span style={{ minWidth: 0 }}>
          <span className="s-b" style={{ display: 'block' }}>
            {t('Яаралтай тусламж')}
          </span>
          <span className="s-small s-mu">{phone ?? t('Холбоо барих')}</span>
        </span>
        <span className="s-tile-go">
          <Icon name="right" size={18} />
        </span>
      </a>
    </div>
  );
}
