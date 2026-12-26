import { pick, useLang, useT } from './i18n';
import { Icon } from './Icons';
import { Loading } from './SiteFrame';
import { usePublic, type Faq, type Promotion, type Reviews } from './useSiteContent';

/** Questions the admin entered (Вэбсайт tab), as the design's accordion. */
export function FaqList({ limit, columns = 1, emptyText }: { limit?: number; columns?: 1 | 2; emptyText?: string }) {
  const t = useT();
  const { lang } = useLang();
  const { data, error } = usePublic<{ faqs: Faq[] }>('/public/faqs');
  const faqs = data?.faqs ?? null;
  if (!faqs) return <Loading error={error} />;
  if (faqs.length === 0) return emptyText ? <p className="s-mu s-small">{emptyText}</p> : null;
  return (
    <div className={columns === 2 ? 's-grid s-g2' : 's-grid'} style={{ gap: 12, alignItems: 'start' }}>
      {faqs.slice(0, limit).map((f, i) => (
        <details key={f.id} className="s-faq" data-testid="site-faq" open={i === 0}>
          <summary>
            {pick(lang, f.question, f.questionEn)}
            <Icon name="down" size={18} />
          </summary>
          <p style={{ whiteSpace: 'pre-line' }}>{pick(lang, f.answer, f.answerEn)}</p>
        </details>
      ))}
      {limit !== undefined && faqs.length > limit && (
        <a href="/faq" className="s-link s-small">
          {t('Бүх асуулт')} <Icon name="right" size={16} />
        </a>
      )}
    </div>
  );
}

function Stars({ n, label }: { n: number; label: string }) {
  return (
    <span aria-label={label} style={{ color: '#d97706', letterSpacing: 2 }}>
      {'★'.repeat(n)}
      <span style={{ color: 'var(--s-line)' }}>{'★'.repeat(5 - n)}</span>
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
    <section className="s-wrap s-sec">
      <h2 className="s-h2">{t('Үйлчлүүлэгчдийн сэтгэгдэл')}</h2>
      <p className="s-lead">
        {t('Үзлэгийн дараа үнэлгээ өгч, нийтлэхийг зөвшөөрсөн үйлчлүүлэгчдийн сэтгэгдэл. Нэрийг харуулахгүй.')}
      </p>
      <div className="s-hrow" style={{ marginTop: 24 }} data-testid="review-row">
        {reviews.map((r, i) => (
          <figure key={`${r.month}-${i}`} className="s-card s-pad" data-testid="site-review" style={{ margin: 0 }}>
            <Stars n={r.stars} label={starsLabel(r.stars)} />
            {r.comment && <blockquote style={{ margin: '10px 0 0' }}>“{r.comment}”</blockquote>}
            <figcaption className="s-tiny s-mu" style={{ marginTop: 10 }}>
              {t('Үйлчлүүлэгч')} · {r.month.replace('-', '.')}
            </figcaption>
          </figure>
        ))}
      </div>
      {google && (
        <div style={{ marginTop: 28 }} data-testid="google-reviews">
          <p className="s-b">
            Google: {google.rating.toFixed(1)} ★ · {google.total} {t('сэтгэгдэл')}
          </p>
          <div className="s-grid s-g3" style={{ marginTop: 14 }}>
            {google.reviews.map((r, i) => (
              <figure key={`${r.author}-${i}`} className="s-card s-pad" style={{ margin: 0 }}>
                <Stars n={r.stars} label={starsLabel(r.stars)} />
                <blockquote style={{ margin: '10px 0 0' }}>{r.text}</blockquote>
                <figcaption className="s-tiny s-mu" style={{ marginTop: 10 }}>
                  {r.author} · Google
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}
    </section>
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
    <section className="s-wrap s-sec-sm">
      <div className="s-grid s-g2" aria-label={t('Урамшуулал')} role="region">
        {list.map((p) => (
          <article
            key={p.id}
            className="s-card s-pad"
            data-testid="site-promotion"
            style={{ borderLeft: '6px solid var(--s-accent)' }}
          >
            <span className="s-tag">{t('УРАМШУУЛАЛ')}</span>
            <h3 className="s-h3" style={{ marginTop: 8 }}>
              {pick(lang, p.title, p.titleEn)}
            </h3>
            {p.body && <p className="s-small s-mu">{pick(lang, p.body, p.bodyEn)}</p>}
            <p className="s-tiny s-b" style={{ marginTop: 8, color: 'var(--s-link)' }}>
              {t('Дуусах өдөр:')} {p.endsOn.replaceAll('-', '.')}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
