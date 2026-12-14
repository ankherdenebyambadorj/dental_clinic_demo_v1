import type { ReactNode } from 'react';
import type { Clinic } from '../clinic/useClinic';
import { Icon, IconTile, type IconName } from './Icons';
import { hoursLines } from './pages';
import { BOOK_URL, BookBand, cssVars, H2, PageHero, Section, telHref } from './SiteFrame';

function mapUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export function ContactPage({ clinic }: { clinic: Clinic }) {
  const hours = clinic.branches[0] ? hoursLines(clinic.branches[0].hours) : [];
  return (
    <>
      <PageHero title="Холбоо барих" lead="Асуух зүйл байвал ресепшнд залгаарай, эсвэл цагаа онлайнаар захиалаарай." />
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
            <h2 style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.01em' }}>Цагаа захиалах уу?</h2>
            <p className="gi-mu" style={{ fontSize: 18 }}>
              Салбар, эмч, цагаа сонгоод нэр, утсаа үлдээнэ. Ресепшн тантай утсаар холбогдож баталгаажуулна.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
              <a href={BOOK_URL} className="gi-btn">
                Цаг захиалах
              </a>
              {clinic.phone && (
                <a href={telHref(clinic.phone)} className="gi-ghost">
                  <Icon name="phone" />
                  Залгах
                </a>
              )}
            </div>
            <p className="gi-mu" style={{ fontSize: 14 }}>
              Өмнө нь манайд үзүүлсэн бол өвчтөний апп-аас цаг, төлбөр, эмчилгээгээ харж болно.{' '}
              <a href="/app" style={{ color: '#6A4CF0', fontWeight: 700 }}>
                Өвчтөний апп
              </a>
            </p>
          </div>
          <div style={{ gridColumn: 'span 5', display: 'flex', flexDirection: 'column', gap: 20 }}>
            {clinic.phone && (
              <InfoCard icon="phone" label="Утас">
                <a href={telHref(clinic.phone)} style={{ fontSize: 24 }}>
                  {clinic.phone}
                </a>
              </InfoCard>
            )}
            {clinic.address && (
              <InfoCard icon="pin" label="Хаяг">
                {clinic.address}
              </InfoCard>
            )}
            {hours.length > 0 && (
              <InfoCard icon="clock" label="Ажиллах цаг">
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
      {clinic.branches.length > 0 && (
        <Section top={112} id="branches">
          <div className="gi-reveal" style={{ marginBottom: 40 }}>
            <H2>Манай салбарууд</H2>
            <p className="gi-mu" style={{ marginTop: 12 }}>
              Танд ойр салбараа сонгоорой.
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
                    Утас: <a href={telHref(b.phone)}>{b.phone}</a>
                  </p>
                )}
                {hoursLines(b.hours).map((h) => (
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
                      color: '#6A4CF0',
                    }}
                  >
                    Газрын зураг дээр харах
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
        <div style={{ marginTop: 2, fontSize: 19, fontWeight: 800, color: '#112D4E', lineHeight: 1.35 }}>
          {children}
        </div>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <PageHero title="Хуудас олдсонгүй" lead="Энэ хаягаар хуудас алга. Нүүр хуудас руу буцна уу.">
      <div style={{ marginTop: 32 }}>
        <a href="/" className="gi-btn">
          Нүүр хуудас
        </a>
      </div>
    </PageHero>
  );
}
