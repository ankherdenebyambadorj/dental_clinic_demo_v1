import { useRef, useState, type ReactNode } from 'react';
import { useDismiss } from '../../lib/useDismiss';
import type { Clinic } from '../clinic/useClinic';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { useLang, useT } from './i18n';
import { Icon } from './Icons';
import { BOOK_URL, clinicHours, hoursLines, NAV, SITE_PAGES, type SitePage } from './pages';
import { LangSwitch, MessengerButton } from './SiteChat';
import './site.css';
import './motion.css';

export { BOOK_URL };

export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

/** The clinic logo, or the tooth mark on a blue circle when the clinic has none. */
export function BrandMark({ clinic, size = 44 }: { clinic: Clinic; size?: number }) {
  return (
    <span className="s-logo" style={{ width: size, height: size }} aria-hidden>
      {clinic.logoUrl ? (
        <img src={clinic.logoUrl} alt="" />
      ) : (
        <svg viewBox="0 0 24 24" width={size * 0.55} height={size * 0.55} fill="currentColor">
          <path d="M7 3.5c1.9 0 3 .9 5 .9s3.1-.9 5-.9c2.6 0 4 2.2 4 5 0 3.4-1.6 5.2-2.3 8.4-.5 2.4-1 4.6-2.4 4.6-1.6 0-1.6-4.6-4.3-4.6s-2.7 4.6-4.3 4.6c-1.4 0-1.9-2.2-2.4-4.6C4.6 13.7 3 11.9 3 8.5c0-2.8 1.4-5 4-5z" />
        </svg>
      )}
    </span>
  );
}

/** Small pale chip above a heading ("ҮЙЛЧИЛГЭЭ"). */
export function Eyebrow({ children }: { children: ReactNode }) {
  return <span className="s-eyebrow">{children}</span>;
}

/** The signed-in patient shown in the top bar instead of «Нэвтрэх». */
export interface SiteUser {
  name: string;
  href: string;
}

/** Top bar: clinic, page links, theme switch, the signed-in patient, booking; a menu button below 1100px. */
export function SiteNav(props: { clinic: Clinic; active: SitePage | null; brandHref?: string; user?: SiteUser }) {
  const [open, setOpen] = useState(false);
  const head = useRef<HTMLElement>(null);
  const burger = useRef<HTMLButtonElement>(null);
  useDismiss(
    open,
    () => {
      setOpen(false);
      burger.current?.focus();
    },
    head,
  );
  const t = useT();
  const links = NAV.flatMap((id) => SITE_PAGES.filter((p) => p.id === id));
  const current = (id: SitePage) => (id === props.active ? 'page' : undefined);
  const account = props.user ? (
    <a href={props.user.href} className="s-user" data-testid="site-user">
      <span className="s-avatar">
        <Icon name="user" size={18} />
      </span>
      <span>{props.user.name}</span>
    </a>
  ) : (
    <a href="/app" className="s-btn2 s-btn-sm">
      {t('Нэвтрэх')}
    </a>
  );
  return (
    <header className="s-head s-wrap" ref={head}>
      <nav aria-label={t('Вэбсайтын цэс')} className="s-nav">
        <a href={props.brandHref ?? '/'} className="s-brand">
          <BrandMark clinic={props.clinic} />
          <span data-testid="clinic-name">{props.clinic.name}</span>
        </a>
        <div className="s-links">
          {links.map((p) => (
            <a key={p.id} href={p.path} aria-current={current(p.id)}>
              {t(p.label)}
            </a>
          ))}
        </div>
        <div className="s-tools">
          <span className="s-hide-phone">
            <ThemeSwitch />
          </span>
          <span className="s-hide-tab">
            <LangSwitch clinic={props.clinic} />
          </span>
          {/* Design page 1: no sign-in button in the bar; it stays in the menu and the footer. */}
          {props.user && <span className="s-hide-tab">{account}</span>}
          <a href={BOOK_URL} className="s-btn s-btn-sm s-hide-phone">
            {t('Цаг захиалах')}
          </a>
          <button
            ref={burger}
            type="button"
            className="s-burger"
            aria-label={open ? t('Цэсийг хаах') : t('Цэс нээх')}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Icon name={open ? 'close' : 'menu'} />
          </button>
        </div>
      </nav>
      {open && (
        // Picking a page or a tool closes the menu (anchors and same-page links included).
        <div
          className="s-menu s-card"
          data-testid="site-menu"
          onClick={(e) => (e.target as Element).closest('a') && setOpen(false)}
        >
          {SITE_PAGES.map((p) => (
            <a key={p.id} href={p.path} aria-current={current(p.id)}>
              {t(p.label)}
            </a>
          ))}
          <div className="s-menu-tools">
            <ThemeSwitch />
            <LangSwitch clinic={props.clinic} />
            {account}
            <a href={BOOK_URL} className="s-btn s-btn-sm">
              {t('Цаг захиалах')}
            </a>
          </div>
        </div>
      )}
    </header>
  );
}

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h4>{title}</h4>
      <div className="s-foot-col">{children}</div>
    </div>
  );
}

export function SiteFooter({ clinic, services }: { clinic: Clinic; services: { id: string; name: string }[] }) {
  const t = useT();
  const { lang } = useLang();
  const hours = hoursLines(clinicHours(clinic), lang);
  const info = SITE_PAGES.filter((p) => !p.top && p.id !== 'home');
  return (
    <footer className="s-foot">
      <div className="s-wrap">
        <div className="s-foot-top">
          <div>
            <div className="s-brand">
              <BrandMark clinic={clinic} size={40} />
              <span>{clinic.name}</span>
            </div>
            <p className="s-foot-col" style={{ marginTop: 14, maxWidth: 320 }}>
              {t('Онлайн цаг захиалга 24/7. Таны инээмсэглэлд зориулав.')}
            </p>
          </div>
          <FooterColumn title={t('Үйлчилгээ')}>
            {services.slice(0, 3).map((s) => (
              <a key={s.id} href={`/services/${s.id}`}>
                {s.name}
              </a>
            ))}
            <a href="/services">{t('Бүх үйлчилгээ')}</a>
          </FooterColumn>
          <FooterColumn title={t('Эмнэлэг')}>
            <a href="/about">{t('Бидний тухай')}</a>
            <a href="/dentists">{t('Эмч нар')}</a>
            <a href="/pricing">{t('Үнийн жагсаалт')}</a>
            {info.map((p) => (
              <a key={p.id} href={p.path}>
                {t(p.label)}
              </a>
            ))}
          </FooterColumn>
          <FooterColumn title={t('Холбоо барих')}>
            {clinic.phone && <a href={telHref(clinic.phone)}>{clinic.phone}</a>}
            {clinic.address && <span>{clinic.address}</span>}
            {hours.length === 0 && <span>{t('Ресепшнээс лавлана уу')}</span>}
            {hours.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </FooterColumn>
        </div>
        <div className="s-foot-bottom">
          <span>
            © {new Date().getFullYear()} {clinic.name}. {t('Бүх эрх хуулиар хамгаалагдсан.')}
          </span>
          <span className="s-row" style={{ flexWrap: 'wrap' }}>
            <a href="/app">{t('Өвчтөний хэсэг')}</a>
            <a href="/staff">{t('Ажилтны нэвтрэх')}</a>
            {clinic.facebookUrl && (
              <a
                className="s-social"
                href={clinic.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
              >
                f
              </a>
            )}
            {clinic.instagramUrl && (
              <a
                className="s-social"
                href={clinic.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
              >
                ig
              </a>
            )}
          </span>
        </div>
      </div>
    </footer>
  );
}

/** Background, top bar and footer shared by every website page, /book and the patient pages. */
export function SiteShell(props: {
  clinic: Clinic;
  active: SitePage | null;
  services?: { id: string; name: string }[];
  brandHref?: string;
  user?: SiteUser;
  /** The phone-only booking bar fixed at the bottom; off on /book and the patient pages. */
  stickyBook?: boolean;
  children: ReactNode;
}) {
  const t = useT();
  const sticky = props.stickyBook !== false;
  return (
    <>
      <div className={sticky ? 'st st-sticky' : 'st'}>
        <div className="s-progress" aria-hidden />
        <SiteNav clinic={props.clinic} active={props.active} brandHref={props.brandHref} user={props.user} />
        <main>{props.children}</main>
        <SiteFooter clinic={props.clinic} services={props.services ?? []} />
      </div>
      {sticky && (
        <div className="s-sticky" data-testid="sticky-book">
          <span>{t('6 алхамд цаг захиална')}</span>
          <a href={BOOK_URL} className="s-btn s-btn-sm">
            {t('Цаг захиалах')}
          </a>
        </div>
      )}
      <MessengerButton clinic={props.clinic} sticky={sticky} />
    </>
  );
}

/** Loading text, or the server's message when the list could not load. */
export function Loading({ error }: { error: string | null }) {
  const t = useT();
  return (
    <p className="s-mu" role={error ? 'alert' : 'status'}>
      {error ?? t('Ачааллаж байна…')}
    </p>
  );
}
