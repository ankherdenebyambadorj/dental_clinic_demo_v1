import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { injectMeta, robotsTxt } from './seo';

const html = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');

describe('Блогийн хуудасны meta tag', () => {
  it('гарчиг, тайлбар, Open Graph, canonical-ыг index.html-д оруулна', () => {
    const out = injectMeta(
      html,
      { title: 'Шүд угаах <зөв> арга · Эмнэлэг', description: 'Өдөрт "2" удаа.', type: 'article' },
      'https://clinic.example/blog/shud-ugaah',
    );
    expect(out).toContain('<title>Шүд угаах &lt;зөв&gt; арга · Эмнэлэг</title>');
    expect(out).toContain('<meta name="description" content="Өдөрт &quot;2&quot; удаа." />');
    expect(out).toContain('<meta property="og:title" content="Шүд угаах &lt;зөв&gt; арга · Эмнэлэг" />');
    expect(out).toContain('<meta property="og:type" content="article" />');
    expect(out).toContain('<link rel="canonical" href="https://clinic.example/blog/shud-ugaah" />');
    expect(out.match(/name="description"/g)).toHaveLength(1);
    expect(out).not.toContain('удирдлагын систем');
  });

  it('robots.txt апп, API-г хааж, sitemap-ыг заана', () => {
    const txt = robotsTxt('https://clinic.example');
    expect(txt).toContain('Disallow: /staff');
    expect(txt).toContain('Sitemap: https://clinic.example/sitemap.xml');
  });
});
