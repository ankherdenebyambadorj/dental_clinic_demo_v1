import type { ReactNode } from 'react';
import { useT } from './i18n';
import { CompareSlider } from './SiteCards';
import { cssVars, H2, Section } from './SiteFrame';
import type { SiteImage, SiteResult } from './useSiteMedia';

/** The clinic's own photos, small first (thumbnail) and lazy; the sample pictures when there are none. */
export function GalleryGrid({ images, fallback }: { images: SiteImage[]; fallback: ReactNode }) {
  const t = useT();
  if (images.length === 0) return <>{fallback}</>;
  return (
    <div
      className="gi-g gi-c3"
      data-testid="site-gallery"
      style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 20 }}
    >
      {images.map((img) => (
        <figure key={img.id} className="gi-zoom gi-photo" style={{ borderRadius: 24, margin: 0, aspectRatio: '4 / 3' }}>
          <img
            src={img.thumbUrl}
            srcSet={`${img.thumbUrl} 600w, ${img.url} ${img.width}w`}
            sizes="(max-width: 640px) 100vw, 33vw"
            width={img.width}
            height={img.height}
            alt={img.caption || t('Эмнэлгийн зураг')}
            loading="lazy"
            decoding="async"
          />
          {img.caption && (
            <figcaption className="gi-cap">
              <i />
              {img.caption}
            </figcaption>
          )}
        </figure>
      ))}
    </div>
  );
}

/** "Өвчтөний апп": screenshots the admin uploaded, and a button that opens /app. */
export function AppSection({ shots }: { shots: SiteImage[] }) {
  const t = useT();
  return (
    <Section>
      <div
        className="gi-glass gi-g gi-stk gi-g12"
        data-testid="site-app"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(12,minmax(0,1fr))',
          gap: 32,
          alignItems: 'center',
          padding: 'calc(48px*var(--cs))',
          borderRadius: 36,
        }}
      >
        <div style={{ gridColumn: shots.length > 0 ? 'span 5' : 'span 12' }}>
          <H2>{t('Өвчтөний апп')}</H2>
          <p className="gi-mu" style={{ marginTop: 14, maxWidth: 460 }}>
            {t(
              'Цагаа харах, цуцлах, эмчилгээ ба төлбөрөө шалгах, эмчийн зөвшөөрсөн рентген зургаа үзэх. Утсандаа суулгаж болно.',
            )}
          </p>
          <a href="/app" className="gi-btn" style={{ marginTop: 28 }}>
            {t('Аппаа нээх')}
          </a>
        </div>
        {shots.length > 0 && (
          <div
            style={{
              gridColumn: 'span 7',
              display: 'grid',
              gridTemplateColumns: `repeat(${Math.min(shots.length, 3)},minmax(0,1fr))`,
              gap: 16,
            }}
          >
            {shots.slice(0, 3).map((s, i) => (
              <img
                key={s.id}
                className="gi-pop"
                src={s.thumbUrl}
                width={s.width}
                height={s.height}
                alt={s.caption || t('Аппын дэлгэц')}
                loading="lazy"
                decoding="async"
                style={{
                  ...cssVars({ '--i': i }),
                  width: '100%',
                  height: 'auto',
                  borderRadius: 22,
                  boxShadow: '0 24px 48px -24px rgba(17,45,78,.45)',
                }}
              />
            ))}
          </div>
        )}
      </div>
    </Section>
  );
}

/** Real before and after pairs, shown only with the patient's recorded consent. */
export function RealResults({ results }: { results: SiteResult[] }) {
  return (
    <div
      className="gi-g gi-c2"
      data-testid="site-results"
      style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 24 }}
    >
      {results.map((r) => (
        <div key={r.id} className="gi-glass" style={{ padding: 14, borderRadius: 32 }}>
          <CompareSlider before={r.beforeUrl} after={r.afterUrl} label={r.title} example={false} />
          <h3 style={{ fontSize: 20, fontWeight: 800, padding: '16px 10px 6px' }}>{r.title}</h3>
        </div>
      ))}
    </div>
  );
}
