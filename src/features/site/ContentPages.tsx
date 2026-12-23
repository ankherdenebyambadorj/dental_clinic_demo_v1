import { useEffect } from 'react';
import { pick, useLang, useT } from './i18n';
import { Loading } from './SiteCards';
import { BookBand, cssVars, PageHero, Section } from './SiteFrame';
import { usePublic, type Faq, type Post, type PostSummary } from './useSiteContent';

/** The browser tab title of an article page; the server sets the same one for search engines. */
function usePageTitle(title: string | null, clinicName: string) {
  useEffect(() => {
    if (title) document.title = `${title} · ${clinicName}`;
  }, [title, clinicName]);
}

/** Plain text split into paragraphs on blank lines (no HTML from the database). */
function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i} style={{ marginTop: i === 0 ? 0 : 18, whiteSpace: 'pre-line' }}>
            {p}
          </p>
        ))}
    </>
  );
}

const day = (iso: string) => {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ulaanbaatar' }).format(d);
  return parts.replaceAll('-', '.');
};

export function FaqPage() {
  const t = useT();
  const { lang } = useLang();
  const { data, error } = usePublic<{ faqs: Faq[] }>('/public/faqs');
  const faqs = data?.faqs ?? null;
  return (
    <>
      <PageHero title={t('Түгээмэл асуулт')} lead={t('Үйлчлүүлэгчдийн ихэвчлэн асуудаг асуулт, хариулт.')} />
      <Section top={40}>
        {!faqs && <Loading error={error} />}
        {faqs && faqs.length === 0 && (
          <p className="gi-mu" style={{ fontWeight: 700 }}>
            {t('Асуулт хараахан нэмэгдээгүй байна. Асуух зүйлээ ресепшнээс асуугаарай.')}
          </p>
        )}
        <div style={{ display: 'grid', gap: 16, maxWidth: 860 }}>
          {faqs?.map((f, i) => (
            <details
              key={f.id}
              className="gi-glass gi-faq gi-pop"
              data-testid="site-faq"
              style={{ ...cssVars({ '--i': i % 4 }) }}
              open={i === 0}
            >
              <summary>{pick(lang, f.question, f.questionEn)}</summary>
              <div className="gi-mu" style={{ marginTop: 12, fontSize: 17 }}>
                <Paragraphs text={pick(lang, f.answer, f.answerEn)} />
              </div>
            </details>
          ))}
        </div>
      </Section>
      <BookBand text={t('Өөр асуулт байвал ресепшнд залгаарай, эсвэл цагаа онлайнаар захиалаарай.')} />
    </>
  );
}

export function BlogPage({ clinicName }: { clinicName: string }) {
  const t = useT();
  const { lang } = useLang();
  const { data, error } = usePublic<{ posts: PostSummary[] }>('/public/posts');
  const posts = data?.posts ?? null;
  usePageTitle(t('Блог'), clinicName);
  return (
    <>
      <PageHero title={t('Блог')} lead={t('Шүдний эрүүл мэндийн зөвлөгөө, эмнэлгийн мэдээ.')} />
      <Section top={40}>
        {!posts && <Loading error={error} />}
        {posts && posts.length === 0 && (
          <p className="gi-mu" style={{ fontWeight: 700 }}>
            {t('Нийтлэл хараахан алга.')}
          </p>
        )}
        <div
          className="gi-g gi-c3t2"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 24 }}
        >
          {posts?.map((p, i) => (
            <a
              key={p.slug}
              href={`/blog/${p.slug}`}
              className="gi-glass gi-card gi-pop"
              data-testid="site-post"
              style={{ ...cssVars({ '--i': i % 3 }), padding: 'calc(28px*var(--cs))', display: 'block' }}
            >
              <span className="gi-mu" style={{ fontSize: 14, fontWeight: 700 }}>
                {day(p.publishedAt)}
              </span>
              <h2 style={{ marginTop: 8, fontSize: 22, fontWeight: 800, color: 'var(--gi-ink)' }}>
                {pick(lang, p.title, p.titleEn)}
              </h2>
              {p.excerpt && (
                <p className="gi-mu" style={{ marginTop: 8, fontSize: 16 }}>
                  {pick(lang, p.excerpt, p.excerptEn)}
                </p>
              )}
              <span style={{ marginTop: 14, display: 'inline-block', fontWeight: 700, color: 'var(--gi-accent-text)' }}>
                {t('Унших')} →
              </span>
            </a>
          ))}
        </div>
      </Section>
    </>
  );
}

export function ArticlePage({ slug, clinicName }: { slug: string; clinicName: string }) {
  const t = useT();
  const { lang } = useLang();
  const { data, error, missing } = usePublic<{ post: Post }>(`/public/posts/${slug}`);
  const post = data?.post ?? null;
  usePageTitle(post ? pick(lang, post.title, post.titleEn) : null, clinicName);
  if (missing) {
    return (
      <PageHero title={t('Нийтлэл олдсонгүй')} lead={t('Энэ нийтлэл устсан эсвэл хараахан нийтлэгдээгүй байна.')}>
        <div style={{ marginTop: 32 }}>
          <a href="/blog" className="gi-btn">
            {t('Бүх нийтлэл')}
          </a>
        </div>
      </PageHero>
    );
  }
  if (!post) {
    return (
      <Section top={64}>
        <Loading error={error} />
      </Section>
    );
  }
  return (
    <>
      <PageHero title={pick(lang, post.title, post.titleEn)} lead={pick(lang, post.excerpt, post.excerptEn)}>
        <p className="gi-mu" style={{ marginTop: 16, fontWeight: 700 }}>
          {day(post.publishedAt)}
        </p>
      </PageHero>
      <Section top={24}>
        <article
          className="gi-glass"
          data-testid="site-article"
          style={{ maxWidth: 820, padding: 'calc(44px*var(--cs))', borderRadius: 32, fontSize: 18, lineHeight: 1.7 }}
        >
          <Paragraphs text={pick(lang, post.body, post.bodyEn)} />
        </article>
        <a
          href="/blog"
          style={{ marginTop: 24, display: 'inline-block', fontWeight: 700, color: 'var(--gi-accent-text)' }}
        >
          ← {t('Бүх нийтлэл')}
        </a>
      </Section>
      <BookBand text={t('Салбар, эмч, цагаа сонгоод нэр, утсаа үлдээхэд л хангалттай.')} />
    </>
  );
}
