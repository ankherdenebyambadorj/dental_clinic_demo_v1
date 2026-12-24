import { useEffect } from 'react';
import { pick, useLang, useT } from './i18n';
import { Icon } from './Icons';
import { FaqList } from './SiteExtras';
import { Eyebrow, Loading } from './SiteFrame';
import { usePublic, type Post, type PostSummary } from './useSiteContent';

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

const day = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ulaanbaatar' }).format(new Date(iso)).replaceAll('-', '.');

function Head({ eyebrow, title, lead }: { eyebrow: string; title: string; lead: string }) {
  return (
    <section className="s-wrap s-hero">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h1 className="s-h1">{title}</h1>
      {lead && <p className="s-lead">{lead}</p>}
    </section>
  );
}

export function FaqPage() {
  const t = useT();
  return (
    <>
      <Head
        eyebrow={t('Асуулт')}
        title={t('Түгээмэл асуулт')}
        lead={t('Үйлчлүүлэгчдийн ихэвчлэн асуудаг асуулт, хариулт.')}
      />
      <section className="s-wrap s-sec-sm" style={{ maxWidth: 900, marginInline: 'auto' }}>
        <FaqList emptyText={t('Асуулт хараахан нэмэгдээгүй байна. Асуух зүйлээ ресепшнээс асуугаарай.')} />
      </section>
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
      <Head eyebrow={t('Блог')} title={t('Блог')} lead={t('Шүдний эрүүл мэндийн зөвлөгөө, эмнэлгийн мэдээ.')} />
      <section className="s-wrap s-sec-sm">
        {!posts && <Loading error={error} />}
        {posts && posts.length === 0 && <p className="s-mu">{t('Нийтлэл хараахан алга.')}</p>}
        <div className="s-grid s-g3">
          {posts?.map((p) => (
            <a key={p.slug} href={`/blog/${p.slug}`} className="s-card s-pad" data-testid="site-post">
              <span className="s-tiny s-mu s-b">{day(p.publishedAt)}</span>
              <h2 className="s-h3" style={{ marginTop: 6 }}>
                {pick(lang, p.title, p.titleEn)}
              </h2>
              {p.excerpt && <p className="s-small s-mu">{pick(lang, p.excerpt, p.excerptEn)}</p>}
              <span className="s-link s-small" style={{ marginTop: 12 }}>
                {t('Унших')} <Icon name="right" size={16} />
              </span>
            </a>
          ))}
        </div>
      </section>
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
      <section className="s-wrap s-hero">
        <h1 className="s-h1">{t('Нийтлэл олдсонгүй')}</h1>
        <p className="s-lead">{t('Энэ нийтлэл устсан эсвэл хараахан нийтлэгдээгүй байна.')}</p>
        <a href="/blog" className="s-btn" style={{ marginTop: 24 }}>
          {t('Бүх нийтлэл')}
        </a>
      </section>
    );
  }
  if (!post) return <Loading error={error} />;
  return (
    <>
      <section className="s-wrap s-hero">
        <nav className="s-crumbs" aria-label={t('Хуудасны зам')}>
          <a href="/blog">{t('Блог')}</a>
          <span aria-hidden>›</span>
          <span className="s-tiny">{day(post.publishedAt)}</span>
        </nav>
        <h1 className="s-h1" style={{ marginTop: 12 }}>
          {pick(lang, post.title, post.titleEn)}
        </h1>
        {post.excerpt && <p className="s-lead">{pick(lang, post.excerpt, post.excerptEn)}</p>}
      </section>
      <section className="s-wrap s-sec-sm">
        <article
          className="s-card s-pad-lg"
          data-testid="site-article"
          style={{ maxWidth: 820, fontSize: 18, lineHeight: 1.7 }}
        >
          <Paragraphs text={pick(lang, post.body, post.bodyEn)} />
        </article>
        <a href="/blog" className="s-link" style={{ marginTop: 20 }}>
          <Icon name="back" size={16} /> {t('Бүх нийтлэл')}
        </a>
      </section>
    </>
  );
}
