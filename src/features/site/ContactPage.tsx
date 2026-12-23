import type { ReactNode } from 'react';
import type { Clinic } from '../clinic/useClinic';
import { useLang, useT } from './i18n';
import { Icon, IconTile, type IconName } from './Icons';
import { clinicHours, hoursLines } from './pages';
import { BOOK_URL, BookBand, cssVars, H2, PageHero, Section, telHref } from './SiteFrame';

function mapUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

/** Google Maps embed and directions from the coordinates in settings. */
export function mapLinks(location: { lat: number; lng: number }): { embed: string; directions: string } {
  const at = `${location.lat},${location.lng}`;
  return {
    embed: `https://maps.google.com/maps?q=${at}&z=16&output=embed`,
    directions: `https://www.google.com/maps/dir/?api=1&destination=${at}`,
  };
}

export function ContactPage({ clinic }: { clinic: Clinic }) {
  const t = useT();
  const { lang } = useLang();
  const hours = hoursLines(clinicHours(clinic), lang);
  return (
    <>
      <PageHero
        title={t('Холбоо барих')}
        lead={t('Асуух зүйл байвал ресепшнд залгаарай, эсвэл цагаа онлайнаар захиалаарай.')}
      />
      <Section top={56}>
        <div
          className="gi-g gi-g12"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(12,minmax(0,1fr))', gap: 24, alignItems: 'start' }}
        >
          <div
            className="gi-glass"
            style={{
              gridColumn: 'span 7',
              padding: 'calc(44px*var(--cs))',
              borderRadius: 32,
              display: 'flex',
              flexDirection: 'column',
              gap: 22,
            }}
          >
            <h2 style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.01em' }}>{t('Цагаа захиалах уу?')}</h2>
            <p className="gi-mu" style={{ fontSize: 18 }}>
              {t('Салбар, эмч, цагаа сонгоод нэр, утсаа үлдээнэ. Сул цаг сонгосон тул захиалга шууд баталгаажна.')}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
              <a href={BOOK_URL} className="gi-btn">
                {t('Цаг захиалах')}
              </a>
              {clinic.phone && (
                <a href={telHref(clinic.phone)} className="gi-ghost">
                  <Icon name="phone" />
                  {t('Залгах')}
                </a>
              )}
            </div>
            <p className="gi-mu" style={{ fontSize: 14 }}>
              {t('Өмнө нь манайд үзүүлсэн бол өвчтөний апп-аас цаг, төлбөр, эмчилгээгээ харж болно.')}{' '}
              <a href="/app" style={{ color: 'var(--gi-accent-text)', fontWeight: 700 }}>
                {t('Өвчтөний апп')}
              </a>
            </p>
          </div>
          <div style={{ gridColumn: 'span 5', display: 'flex', flexDirection: 'column', gap: 20 }}>
            {clinic.phone && (
              <InfoCard icon="phone" label={t('Утас')}>
                <a href={telHref(clinic.phone)} style={{ fontSize: 24 }}>
                  {clinic.phone}
                </a>
              </InfoCard>
            )}
            {clinic.address && (
              <InfoCard icon="pin" label={t('Хаяг')}>
                {clinic.address}
              </InfoCard>
            )}
            {hours.length > 0 && (
              <InfoCard icon="clock" label={t('Ажиллах цаг')}>
                {hours.map((h) => (
                  <span key={h} style={{ display: 'block' }}>
                    {h}
                  </span>
                ))}
              </InfoCard>
            )}
          </div>
        </div>
      </Section>
      {clinic.location && <ClinicMap location={clinic.location} />}
      {clinic.branches.length > 0 && (
        <Section top={112} id="branches">
          <div className="gi-reveal" style={{ marginBottom: 40 }}>
            <H2>{t('Манай салбарууд')}</H2>
            <p className="gi-mu" style={{ marginTop: 12 }}>
              {t('Танд ойр салбараа сонгоорой.')}
            </p>
          </div>
          <div
            className="gi-g gi-c2"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 24 }}
          >
            {clinic.branches.map((b, i) => (
              <div
                key={b.name}
                className="gi-glass gi-card gi-pop"
                data-testid="site-branch"
                style={{
                  ...cssVars({ '--i': i % 2 }),
                  padding: 'calc(32px*var(--cs))',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <IconTile name="pin" />
                <h3 style={{ marginTop: 10, fontSize: 24, fontWeight: 800 }}>{b.name}</h3>
                {b.address && (
                  <p className="gi-mu" style={{ fontSize: 16 }}>
                    {b.address}
                  </p>
                )}
                {b.phone && (
                  <p className="gi-mu" style={{ fontSize: 16 }}>
                    {t('Утас:')} <a href={telHref(b.phone)}>{b.phone}</a>
                  </p>
                )}
                {hoursLines(b.hours, lang).map((h) => (
                  <p key={h} className="gi-mu" style={{ fontSize: 16 }}>
                    {h}
                  </p>
                ))}
                {b.address && (
                  <a
                    href={mapUrl(b.address)}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      marginTop: 12,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      fontWeight: 700,
                      color: 'var(--gi-accent-text)',
                    }}
                  >
                    {t('Газрын зураг дээр харах')}
                    <Icon name="right" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </Section>
      )}
      <BookBand title="Цагаа одоо захиал" text="Салбар, эмч, цагаа сонгоод нэр, утсаа үлдээхэд л хангалттай." />
    </>
  );
}

/** The clinic on Google Maps, and a "Зам заах" link that opens directions in Google Maps. */
function ClinicMap({ location }: { location: { lat: number; lng: number } }) {
  const t = useT();
  const links = mapLinks(location);
  return (
    <Section top={64} id="map">
      <div className="gi-glass" style={{ padding: 12, borderRadius: 36 }} data-testid="site-map">
        <iframe
          className="gi-map"
          title={t('Эмнэлгийн байршил газрын зураг дээр')}
          src={links.embed}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
      <a href={links.directions} target="_blank" rel="noopener noreferrer" className="gi-btn" style={{ marginTop: 20 }}>
        <Icon name="pin" />
        {t('Зам заах')}
      </a>
    </Section>
  );
}

function InfoCard({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  return (
    <div
      className="gi-glass gi-card"
      style={{ padding: 'calc(28px*var(--cs))', display: 'flex', alignItems: 'center', gap: 22 }}
    >
      <IconTile name={icon} />
      <div>
        <div className="gi-mu" style={{ fontSize: 14, fontWeight: 600 }}>
          {label}
        </div>
        <div style={{ marginTop: 2, fontSize: 19, fontWeight: 800, color: 'var(--gi-ink)', lineHeight: 1.35 }}>
          {children}
        </div>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  const t = useT();
  return (
    <PageHero title={t('Хуудас олдсонгүй')} lead={t('Энэ хаягаар хуудас алга. Нүүр хуудас руу буцна уу.')}>
      <div style={{ marginTop: 32 }}>
        <a href="/" className="gi-btn">
          {t('Нүүр хуудас')}
        </a>
      </div>
    </PageHero>
  );
}
