import { useState, type CSSProperties, type ReactNode } from 'react';
import type { Clinic } from '../clinic/useClinic';
import { useLang, useT } from './i18n';
import { Icon } from './Icons';
import { BOOK_URL, clinicHours, hoursLines, SITE_PAGES, type SitePage } from './pages';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { LangSwitch, MessengerButton } from './SiteChat';
import './site.css';

export { BOOK_URL };

/** Custom properties such as --d (animation delay) and --i (stagger index) for inline styles. */
export function cssVars(vars: Record<`--${string}`, string | number>): CSSProperties {
  return vars as CSSProperties;
}

/** Soft colour light behind a section. */
export function Orb(props: { size: number; color: string; opacity: number; style: CSSProperties; delay?: string }) {
  return (
    <div
      aria-hidden
      className="gi-orb"
      style={{
        width: props.size,
        height: props.size,
        background: props.color,
        opacity: props.opacity,
        animationDelay: props.delay,
        ...props.style,
      }}
    />
  );
}

/** The clinic logo, or the smile mark when the clinic has none. */
export function BrandMark({ clinic, size = 42 }: { clinic: Clinic; size?: number }) {
  if (clinic.logoUrl)
    return (
      <img
        src={clinic.logoUrl}
        alt=""
        style={{ width: size, height: size, borderRadius: size / 3 }}
        className="shrink-0 bg-white object-contain p-0.5"
      />
    );
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: size / 3,
        background: 'var(--gi-accent)',
        boxShadow: '0 10px 20px -10px rgba(37,99,235,.7), inset 0 1px 0 rgba(255,255,255,.4)',
      }}
      className="grid shrink-0 place-items-center"
    >
      <svg
        viewBox="0 0 24 24"
        width={size * 0.57}
        height={size * 0.57}
        fill="none"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinecap="round"
      >
        <path d="M4.5 12.5c2 5.2 13 5.2 15 0" />
        <path d="M12 3.5v2.2M6.2 6l1.3 1.6M17.8 6l-1.3 1.6" />
      </svg>
    </span>
  );
}

/** Top bar: clinic name, page links, booking button; a menu button on narrow screens. */
export function SiteNav({
  clinic,
  active,
  brandHref = '/',
}: {
  clinic: Clinic;
  active: SitePage | null;
  brandHref?: string;
}) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const cls = (id: SitePage, base: string) => (id === active ? `${base} gi-on` : base);
  return (
    <div className="gi-navwrap" style={{ position: 'relative', zIndex: 30, padding: '20px 40px 0', fontSize: 16 }}>
      <nav
        aria-label={t('Вэбсайтын цэс')}
        className="gi-glass gi-navbar"
        style={{
          maxWidth: 1280,
          margin: '0 auto',
          height: 72,
          borderRadius: 999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          padding: '0 12px 0 22px',
        }}
      >
        <a href={brandHref} className="flex min-w-0 items-center gap-3 text-[18px] font-extrabold text-[var(--gi-ink)]">
          <BrandMark clinic={clinic} />
          <span className="max-w-[320px] truncate">{clinic.name}</span>
        </a>
        <div className="gi-nav-links" style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {SITE_PAGES.filter((p) => p.top).map((p) => (
            <a
              key={p.id}
              href={p.path}
              className={cls(p.id, 'gi-navlink')}
              aria-current={p.id === active ? 'page' : undefined}
            >
              {t(p.label)}
            </a>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ThemeSwitch />
          <LangSwitch clinic={clinic} />
          <a href={BOOK_URL} className="gi-btn gi-navcta" style={{ minHeight: 48, padding: '0 24px' }}>
            {t('Цаг захиалах')}
          </a>
          <button
            type="button"
            className="gi-burger"
            aria-label={open ? t('Цэсийг хаах') : t('Цэс нээх')}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Icon name={open ? 'close' : 'menu'} />
          </button>
        </div>
      </nav>
      {open && (
        <div className="gi-glass gi-menu">
          {SITE_PAGES.map((p) => (
            <a key={p.id} href={p.path} className={cls(p.id, 'gi-menulink')}>
              {t(p.label)}
            </a>
          ))}
          <a href={BOOK_URL} className="gi-btn" style={{ marginTop: 8 }}>
            {t('Цаг захиалах')}
          </a>
        </div>
      )}
    </div>
  );
}

/** Wide section with the page's side padding. */
export function Section(props: { children: ReactNode; top?: number; bottom?: number; id?: string }) {
  return (
    <section
      id={props.id}
      className="gi-pad"
      style={{
        position: 'relative',
        maxWidth: 1280,
        margin: '0 auto',
        padding: `calc(${props.top ?? 100}px*var(--sx)) 40px calc(${props.bottom ?? 0}px*var(--sx))`,
      }}
    >
      {props.children}
    </section>
  );
}

export function H2({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <h2
      className="gi-h2"
      style={{
        fontSize: 42,
        lineHeight: 1.15,
        fontWeight: 800,
        letterSpacing: '-0.02em',
        color: light ? '#fff' : undefined,
      }}
    >
      {children}
    </h2>
  );
}

/** Page title block: a big heading and one line under it. */
export function PageHero({ title, lead, children }: { title: string; lead: string; children?: ReactNode }) {
  return (
    <Section top={64}>
      <h1
        className="gi-h1 gi-rise"
        style={{ fontSize: 62, lineHeight: 1.08, fontWeight: 800, letterSpacing: '-0.025em', maxWidth: 860 }}
      >
        {title}
      </h1>
      <p
        className="gi-rise gi-mu"
        style={{ ...cssVars({ '--d': '.12s' }), marginTop: 20, fontSize: 20, maxWidth: 640 }}
      >
        {lead}
      </p>
      {children}
    </Section>
  );
}

/** The blue booking band near the bottom of every page. */
export function BookBand({ title = 'Цагаа нэг минутад захиал', text }: { title?: string; text: string }) {
  const t = useT();
  return (
    <Section top={112} bottom={112}>
      <div
        className="gi-reveal"
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: 'calc(48px*var(--rs))',
          padding: 'calc(72px*var(--bs))',
          color: '#fff',
          background: 'var(--gi-banner)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 32,
        }}
      >
        <Orb size={420} color="#fff" opacity={0.3} style={{ right: -100, top: -160 }} />
        <div style={{ position: 'relative', maxWidth: 640 }}>
          <H2 light>{t(title)}</H2>
          <p style={{ marginTop: 16, fontSize: 18 }}>{t(text)}</p>
        </div>
        <a href={BOOK_URL} className="gi-btn gi-btn-w" style={{ position: 'relative' }}>
          {t('Цаг захиалах')}
        </a>
      </div>
    </Section>
  );
}

export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

export function SiteFooter({ clinic }: { clinic: Clinic }) {
  const t = useT();
  const { lang } = useLang();
  const hours = hoursLines(clinicHours(clinic), lang);
  return (
    <footer
      style={{
        position: 'relative',
        overflow: 'hidden',
        background: 'var(--gi-deep)',
        color: '#fff',
        borderRadius: 'calc(56px*var(--rs)) calc(56px*var(--rs)) 0 0',
        fontSize: 16,
      }}
    >
      <Orb size={520} color="var(--gi-orb-1)" opacity={0.45} style={{ left: -140, top: -200 }} />
      <Orb size={460} color="var(--gi-orb-2)" opacity={0.4} style={{ right: -120, bottom: -220 }} delay="-8s" />
      <div
        className="gi-pad"
        style={{
          position: 'relative',
          maxWidth: 1280,
          margin: '0 auto',
          padding: 'calc(80px*var(--sx)) 40px calc(36px*var(--sx))',
        }}
      >
        <div
          className="gi-g gi-fg gi-g12"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(12,minmax(0,1fr))', gap: '40px 24px' }}
        >
          <div style={{ gridColumn: 'span 5' }}>
            <div className="flex items-center gap-3 text-[20px] font-extrabold">
              <BrandMark clinic={clinic} size={44} />
              {clinic.name}
            </div>
            <p className="gi-mud" style={{ marginTop: 20, maxWidth: 360, fontSize: 17 }}>
              {t('Таны инээмсэглэлд зориулсан тайван, ухаалаг шүдний эмнэлэг.')}
            </p>
            <a href={BOOK_URL} className="gi-btn gi-btn-w" style={{ marginTop: 28 }}>
              {t('Цаг захиалах')}
            </a>
          </div>
          <FooterColumn title={t('Цэс')} span={2}>
            {SITE_PAGES.filter((p) => p.id !== 'contact').map((p) => (
              <a key={p.id} href={p.path}>
                {t(p.label)}
              </a>
            ))}
          </FooterColumn>
          <FooterColumn title={t('Холбоо барих')} span={3}>
            {clinic.phone && (
              <a href={telHref(clinic.phone)}>
                {t('Утас:')} {clinic.phone}
              </a>
            )}
            {clinic.address && (
              <span>
                {t('Хаяг:')} {clinic.address}
              </span>
            )}
            <a href="/contact">{t('Салбарууд')}</a>
            {clinic.facebookUrl && (
              <a href={clinic.facebookUrl} target="_blank" rel="noopener noreferrer">
                Facebook
              </a>
            )}
            {clinic.instagramUrl && (
              <a href={clinic.instagramUrl} target="_blank" rel="noopener noreferrer">
                Instagram
              </a>
            )}
          </FooterColumn>
          <FooterColumn title={t('Ажиллах цаг')} span={2}>
            {hours.length === 0 && <span>{t('Ресепшнээс лавлана уу')}</span>}
            {hours.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </FooterColumn>
        </div>
        <div
          className="gi-mud"
          style={{
            marginTop: 56,
            paddingTop: 28,
            borderTop: '1px solid rgba(255,255,255,.14)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: '12px 32px',
            fontSize: 14,
          }}
        >
          <span>
            © {new Date().getFullYear()} {clinic.name}. {t('Бүх эрх хуулиар хамгаалагдсан.')}
          </span>
          <span className="flex flex-wrap gap-x-6 gap-y-2">
            <a href="/app">{t('Өвчтөний апп')}</a>
            <a href="/staff">{t('Ажилтны нэвтрэх')}</a>
          </span>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, span, children }: { title: string; span: number; children: ReactNode }) {
  return (
    <div style={{ gridColumn: `span ${span}` }}>
      <h4 style={{ fontSize: 16, fontWeight: 700, marginBottom: 18 }}>{title}</h4>
      <div className="gi-mud" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {children}
      </div>
    </div>
  );
}

/** Background, top bar and footer shared by every website page and /book. */
export function SiteShell(props: {
  clinic: Clinic;
  active: SitePage | null;
  brandHref?: string;
  /** The phone-only booking button fixed at the bottom; off on /book itself. */
  stickyBook?: boolean;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <>
      <div className={props.stickyBook === false ? 'gi' : 'gi gi-has-sticky'}>
        <Orb size={640} color="var(--gi-orb-2)" opacity={0.3} style={{ right: -140, top: -120 }} />
        <Orb size={560} color="var(--gi-orb-1)" opacity={0.28} style={{ left: -180, top: 220 }} delay="-6s" />
        <SiteNav clinic={props.clinic} active={props.active} brandHref={props.brandHref} />
        <main>{props.children}</main>
        <SiteFooter clinic={props.clinic} />
      </div>
      {/* Outside .gi: a size container would hold a fixed element inside itself. */}
      {props.stickyBook !== false && (
        <a href={BOOK_URL} className="gi-sticky-book" data-testid="sticky-book">
          {t('Цаг захиалах')}
        </a>
      )}
      <MessengerButton clinic={props.clinic} sticky={props.stickyBook !== false} />
    </>
  );
}
