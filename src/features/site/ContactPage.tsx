import type { Clinic } from '../clinic/useClinic';
import { useLang, useT } from './i18n';
import { Icon, IconBox } from './Icons';
import { clinicHours, hoursLines, hoursRows } from './pages';
import { BOOK_URL, Eyebrow, telHref } from './SiteFrame';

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

/** Design page 5: the blue "Инээмсэглэлээ өнөөдөр эхлүүлээрэй" band. */
export function CtaBanner({ phone }: { phone: string | null }) {
  const t = useT();
  return (
    <section className="s-wrap s-sec">
      <div className="s-banner">
        <h2 className="s-h2" style={{ marginTop: 0, color: '#fff' }}>
          {t('Инээмсэглэлээ өнөөдөр эхлүүлээрэй')}
        </h2>
        <p style={{ marginTop: 8, fontSize: 17 }}>
          {t('Сул цагаа сонгоод нэг минутад захиалаарай. Урьдчилж төлөх шаардлагагүй.')}
        </p>
        <div className="s-row" style={{ flexWrap: 'wrap', marginTop: 24 }}>
          <a href={BOOK_URL} className="s-btn2">
            {t('Цаг захиалах')} <Icon name="right" size={18} />
          </a>
          {phone && (
            <a href={telHref(phone)} className="s-banner-phone">
              <Icon name="phone" size={18} />
              {phone}
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

/** Design page 5: "Цагийн хуваарь", "Холбоо барих" and the map, in one card. */
export function ContactStrip({ clinic }: { clinic: Clinic }) {
  const t = useT();
  const { lang } = useLang();
  const rows = hoursRows(clinicHours(clinic), lang);
  return (
    <section className="s-wrap s-sec-sm">
      <div className="s-card s-pad-lg s-grid s-g3" data-testid="contact-strip">
        <div>
          <h3 className="s-h3" style={{ fontSize: 18 }}>
            {t('Цагийн хуваарь')}
          </h3>
          <ul className="s-hours s-small" style={{ marginTop: 8 }}>
            {rows.length === 0 && <li>{t('Ресепшнээс лавлана уу')}</li>}
            {rows.map((r) => (
              <li key={r.days}>
                <span>{r.days}</span>
                <b>{r.time ?? t('Амарна')}</b>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="s-h3" style={{ fontSize: 18 }}>
            {t('Холбоо барих')}
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
            {clinic.address && (
              <span className="s-row s-small s-b">
                <IconBox name="pin" size="sm" />
                {clinic.address}
              </span>
            )}
            {clinic.phone && (
              <a href={telHref(clinic.phone)} className="s-row s-small s-b">
                <IconBox name="phone" size="sm" />
                {clinic.phone}
              </a>
            )}
          </div>
        </div>
        <MapBox clinic={clinic} />
      </div>
    </section>
  );
}

function MapBox({ clinic }: { clinic: Clinic }) {
  const t = useT();
  if (clinic.location) {
    const links = mapLinks(clinic.location);
    return (
      <div className="s-map" data-testid="site-map">
        <iframe
          title={t('Эмнэлгийн байршил газрын зураг дээр')}
          src={links.embed}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
    );
  }
  return (
    <a
      href={clinic.address ? mapUrl(clinic.address) : '/contact'}
      target={clinic.address ? '_blank' : undefined}
      rel="noreferrer"
      className="s-map"
      style={{ display: 'grid', placeItems: 'center', color: 'var(--s-accent)' }}
    >
      <span className="s-row s-small s-b">
        <Icon name="pin" />
        {t('Газрын зураг дээр харах')}
      </span>
    </a>
  );
}

/** /contact: the design's contact block, every branch and directions. */
export function ContactPage({ clinic }: { clinic: Clinic }) {
  const t = useT();
  const { lang } = useLang();
  return (
    <>
      <section className="s-wrap s-hero">
        <Eyebrow>{t('Холбоо барих')}</Eyebrow>
        <h1 className="s-h1">{t('Холбоо барих')}</h1>
        <p className="s-lead">{t('Асуух зүйл байвал ресепшнд залгаарай, эсвэл цагаа онлайнаар захиалаарай.')}</p>
      </section>
      <ContactStrip clinic={clinic} />
      {clinic.location && (
        <section className="s-wrap s-sec-sm">
          <a href={mapLinks(clinic.location).directions} target="_blank" rel="noopener noreferrer" className="s-btn">
            <Icon name="pin" size={18} />
            {t('Зам заах')}
          </a>
        </section>
      )}
      {clinic.branches.length > 0 && (
        <section className="s-wrap s-sec" id="branches">
          <h2 className="s-h2">{t('Манай салбарууд')}</h2>
          <div className="s-grid s-g2" style={{ marginTop: 20 }}>
            {clinic.branches.map((b) => (
              <article key={b.name} className="s-card s-pad" data-testid="site-branch">
                <div className="s-row">
                  <IconBox name="pin" />
                  <h3 className="s-h3">{b.name}</h3>
                </div>
                <div className="s-small s-mu" style={{ marginTop: 12, display: 'grid', gap: 4 }}>
                  {b.address && <span>{b.address}</span>}
                  {b.phone && (
                    <span>
                      {t('Утас:')} <a href={telHref(b.phone)}>{b.phone}</a>
                    </span>
                  )}
                  {hoursLines(b.hours, lang).map((h) => (
                    <span key={h}>{h}</span>
                  ))}
                </div>
                {b.address && (
                  <a
                    href={mapUrl(b.address)}
                    target="_blank"
                    rel="noreferrer"
                    className="s-link s-small"
                    style={{ marginTop: 12 }}
                  >
                    {t('Газрын зураг дээр харах')} <Icon name="right" size={16} />
                  </a>
                )}
              </article>
            ))}
          </div>
        </section>
      )}
      <CtaBanner phone={clinic.phone} />
    </>
  );
}

export function NotFoundPage() {
  const t = useT();
  return (
    <section className="s-wrap s-hero">
      <h1 className="s-h1">{t('Хуудас олдсонгүй')}</h1>
      <p className="s-lead">{t('Энэ хаягаар хуудас алга. Нүүр хуудас руу буцна уу.')}</p>
      <a href="/" className="s-btn" style={{ marginTop: 24 }}>
        {t('Нүүр хуудас')}
      </a>
    </section>
  );
}
