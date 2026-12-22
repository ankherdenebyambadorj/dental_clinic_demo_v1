import { pick, useLang, useT } from './i18n';
import { cssVars, H2, Section } from './SiteFrame';
import { usePublic, type Promotion, type Reviews } from './useSiteContent';

function Stars({ n, label }: { n: number; label: string }) {
  return (
    <span aria-label={label} style={{ color: '#F5A524', letterSpacing: 2, fontSize: 18 }}>
      {'★'.repeat(n)}
      <span style={{ color: '#cbd5e1' }}>{'★'.repeat(5 - n)}</span>
    </span>
  );
}

/** Patients' own words: only ratings the patient agreed to publish and the admin approved, without names. */
export function ReviewsSection() {
  const t = useT();
  const { data } = usePublic<Reviews>('/public/reviews');
  const reviews = data?.reviews ?? [];
  const google = data?.google ?? null;
  if (reviews.length === 0 && !google) return null;
  const starsLabel = (n: number) => `${n} ${t('од')}`;
  return (
    <Section>
      <div className="gi-reveal" style={{ marginBottom: 40 }}>
        <H2>{t('Үйлчлүүлэгчдийн сэтгэгдэл')}</H2>
        <p className="gi-mu" style={{ marginTop: 12 }}>
          {t('Үзлэгийн дараа үнэлгээ өгч, нийтлэхийг зөвшөөрсөн үйлчлүүлэгчдийн сэтгэгдэл. Нэрийг харуулахгүй.')}
        </p>
      </div>
      <div
        className="gi-g gi-c3t2"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 24 }}
      >
        {reviews.map((r, i) => (
          <figure
            key={`${r.month}-${i}`}
            className="gi-glass gi-card gi-pop"
            data-testid="site-review"
            style={{ ...cssVars({ '--i': i % 3 }), margin: 0, padding: 'calc(28px*var(--cs))' }}
          >
            <Stars n={r.stars} label={starsLabel(r.stars)} />
            {r.comment && (
              <blockquote style={{ margin: '12px 0 0', fontSize: 17, color: 'var(--gi-ink)' }}>
                “{r.comment}”
              </blockquote>
            )}
            <figcaption className="gi-mu" style={{ marginTop: 12, fontSize: 14 }}>
              {t('Үйлчлүүлэгч')} · {r.month.replace('-', '.')}
            </figcaption>
          </figure>
        ))}
      </div>
      {google && (
        <div style={{ marginTop: 32 }} data-testid="google-reviews">
          <p style={{ fontWeight: 800, color: 'var(--gi-ink)', fontSize: 18 }}>
            Google: {google.rating.toFixed(1)} ★ · {google.total} {t('сэтгэгдэл')}
          </p>
          <div
            className="gi-g gi-c3t2"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 24, marginTop: 16 }}
          >
            {google.reviews.map((r, i) => (
              <figure key={`${r.author}-${i}`} className="gi-glass gi-card" style={{ margin: 0, padding: 24 }}>
                <Stars n={r.stars} label={starsLabel(r.stars)} />
                <blockquote style={{ margin: '10px 0 0', fontSize: 16 }}>{r.text}</blockquote>
                <figcaption className="gi-mu" style={{ marginTop: 10, fontSize: 14 }}>
                  {r.author} · Google
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}
    </Section>
  );
}

/** Current offers. The server leaves out ones whose end date has passed. */
export function PromotionsSection() {
  const t = useT();
  const { lang } = useLang();
  const { data } = usePublic<{ promotions: Promotion[] }>('/public/promotions');
  const list = data?.promotions ?? [];
  if (list.length === 0) return null;
  return (
    <Section top={64}>
      <div
        className="gi-g gi-c2"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 24 }}
        aria-label={t('Урамшуулал')}
        role="region"
      >
        {list.map((p, i) => (
          <article
            key={p.id}
            className="gi-glass gi-card gi-pop"
            data-testid="site-promotion"
            style={{
              ...cssVars({ '--i': i % 2 }),
              padding: 'calc(30px*var(--cs))',
              borderLeft: '6px solid var(--gi-accent)',
            }}
          >
            <span className="gi-mu" style={{ fontSize: 13, fontWeight: 800, letterSpacing: '0.06em' }}>
              {t('УРАМШУУЛАЛ')}
            </span>
            <h3 style={{ marginTop: 6, fontSize: 24, fontWeight: 800, color: 'var(--gi-ink)' }}>
              {pick(lang, p.title, p.titleEn)}
            </h3>
            {p.body && (
              <p className="gi-mu" style={{ marginTop: 8, fontSize: 16 }}>
                {pick(lang, p.body, p.bodyEn)}
              </p>
            )}
            <p style={{ marginTop: 12, fontSize: 14, fontWeight: 700, color: 'var(--gi-accent-text)' }}>
              {t('Дуусах өдөр:')} {p.endsOn.replaceAll('-', '.')}
            </p>
          </article>
        ))}
      </div>
    </Section>
  );
}
