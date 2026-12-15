import type { Db } from '../../db/client';
import { getSettings } from '../settings/settings.repository';
import { publicPost, sitemapPosts } from './content.service';

/** Public website pages (src/features/site/pages.ts SITE_PAGES plus FAQ and blog). */
export const SITE_PATHS = [
  '/',
  '/about',
  '/services',
  '/dentists',
  '/pricing',
  '/results',
  '/contact',
  '/faq',
  '/blog',
];
const BLOG_POST = /^\/blog\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/;
const DESCRIPTION_LENGTH = 160;

export interface PageMeta {
  title: string;
  description: string;
  type: 'website' | 'article';
}

const shorten = (text: string) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > DESCRIPTION_LENGTH ? `${flat.slice(0, DESCRIPTION_LENGTH - 1)}…` : flat;
};

/** Title and description for a page: a blog article gets its own; other pages the clinic's. */
export async function pageMeta(db: Db, path: string): Promise<PageMeta> {
  const s = await getSettings(db);
  const clinic = s.clinicName.trim();
  const base: PageMeta = {
    title: clinic,
    description: shorten([clinic, s.clinicAddress].filter(Boolean).join('. ')),
    type: 'website',
  };
  const slug = BLOG_POST.exec(path)?.[1];
  if (!slug) return base;
  const post = await publicPost(db, slug);
  if (!post) return base;
  return {
    title: `${post.title} · ${clinic}`,
    description: shorten(post.excerpt || post.body),
    type: 'article',
  };
}

const escapeHtml = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Puts the page's title, description and Open Graph tags into index.html, so that search
 * engines and link previews see them without running the app. `url` is on the current origin.
 */
export function injectMeta(html: string, meta: PageMeta, url: string): string {
  const title = escapeHtml(meta.title);
  const description = escapeHtml(meta.description);
  // Tags may span lines in index.html (Prettier), so \s+ also matches line breaks.
  const tag = (attr: string) => new RegExp(`<meta\\s+${attr}\\s+content="[^"]*"\\s*/>`);
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(tag('name="description"'), `<meta name="description" content="${description}" />`)
    .replace(tag('property="og:title"'), `<meta property="og:title" content="${title}" />`)
    .replace(tag('property="og:description"'), `<meta property="og:description" content="${description}" />`)
    .replace(tag('property="og:type"'), `<meta property="og:type" content="${meta.type}" />`)
    .replace(
      '</head>',
      `  <meta property="og:url" content="${escapeHtml(url)}" />\n    <link rel="canonical" href="${escapeHtml(url)}" />\n  </head>`,
    );
}

/** sitemap.xml with the website pages and published articles, on the clinic's own domain. */
export async function sitemapXml(db: Db, origin: string): Promise<string> {
  const articles = await sitemapPosts(db);
  const entry = (path: string, lastmod?: Date) =>
    `  <url><loc>${escapeHtml(origin + path)}</loc>${lastmod ? `<lastmod>${lastmod.toISOString().slice(0, 10)}</lastmod>` : ''}</url>`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...SITE_PATHS.map((p) => entry(p)),
    ...articles.map((a) => entry(`/blog/${a.slug}`, a.updatedAt)),
    '</urlset>',
    '',
  ].join('\n');
}

/** robots.txt: the website is open; the apps and the API are not for search engines. */
export function robotsTxt(origin: string): string {
  return [
    'User-agent: *',
    'Disallow: /api/',
    'Disallow: /staff',
    'Disallow: /app',
    'Disallow: /doctor',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}
