import { describe, expect, it } from 'vitest';
import { SITE_PATHS } from '../../../server/features/website/seo';
import { clinicHours, hoursLines, isOpenAt, pageOf, routeOf, SITE_PAGES } from './pages';

describe('Вэбсайтын хуудас', () => {
  it('хаяг бүр өөрийн хуудсыг нээнэ', () => {
    expect(pageOf('/')).toBe('home');
    expect(pageOf('/services')).toBe('services');
    expect(pageOf('/dentists/')).toBe('doctors');
    expect(SITE_PAGES.map((p) => p.path)).toEqual([
      '/',
      '/about',
      '/services',
      '/dentists',
      '/pricing',
      '/results',
      '/contact',
      '/faq',
      '/blog',
    ]);
  });

  it('sitemap.xml вэбсайтын бүх хуудсыг агуулна', () => {
    expect([...SITE_PATHS].sort()).toEqual(SITE_PAGES.map((p) => p.path).sort());
  });

  it('/blog/<хаяг> нийтлэл нээнэ; буруу хаяг "олдсонгүй"', () => {
    expect(routeOf('/blog/tish-ugaah-zov')).toEqual({ page: 'blog', slug: 'tish-ugaah-zov' });
    expect(routeOf('/blog/')).toEqual({ page: 'blog' });
    expect(routeOf('/blog/Буруу хаяг')).toEqual({ page: 'not-found' });
    expect(routeOf('/blog/a/b')).toEqual({ page: 'not-found' });
    expect(pageOf('/faq')).toBe('faq');
  });

  it('вэбсайтын хаяг /app, /doctor аппын service worker-ийн хүрээнд орохгүй', () => {
    // A service worker scope is a plain prefix: "/doctor" also covers "/doctors".
    for (const { path } of SITE_PAGES) {
      expect(path.startsWith('/app') || path.startsWith('/doctor')).toBe(false);
    }
  });

  it('мэдэгдэхгүй хаяг "олдсонгүй" хуудас', () => {
    expect(pageOf('/nope')).toBe('not-found');
    expect(pageOf('/services/x/y')).toBe('not-found');
    expect(pageOf('/dentists/a b')).toBe('not-found');
  });

  it('/services/<id> нэг үйлчилгээ, /dentists/<id> нэг эмчийн хуудас нээнэ (Хувилбар 2)', () => {
    expect(routeOf('/services/s1')).toEqual({ page: 'services', id: 's1' });
    expect(routeOf('/dentists/d1/')).toEqual({ page: 'doctors', id: 'd1' });
  });
});

describe('Ажиллах цаг', () => {
  it('ижил цагтай дараалсан өдрүүдийг нэгтгэж, амралтын өдрийг хэлнэ', () => {
    const hours = {
      mon: ['09:00', '18:00'],
      tue: ['09:00', '18:00'],
      wed: ['09:00', '18:00'],
      thu: ['09:00', '18:00'],
      fri: ['09:00', '18:00'],
      sat: ['10:00', '14:00'],
    } as const;
    expect(hoursLines(hours)).toEqual(['Даваа–Баасан 09:00–18:00', 'Бямба 10:00–14:00', 'Ням амарна']);
  });

  it('дундаа амралттай бол тусад нь бичнэ', () => {
    const hours = { mon: ['09:00', '17:00'], wed: ['09:00', '17:00'] } as const;
    expect(hoursLines(hours)).toEqual([
      'Даваа 09:00–17:00',
      'Лхагва 09:00–17:00',
      'Мягмар, Пүрэв, Баасан, Бямба, Ням амарна',
    ]);
  });

  it('цаг оруулаагүй бол хоосон', () => {
    expect(hoursLines({})).toEqual([]);
  });
});

describe('Вэбсайтын ажиллах цаг', () => {
  const branch = { hours: { mon: ['10:00', '18:00'] as [string, string] } };
  it('тохиргооны эмнэлгийн цагийг эхэлж харуулна', () => {
    expect(clinicHours({ hours: { tue: ['09:00', '17:00'] }, branches: [branch] })).toEqual({
      tue: ['09:00', '17:00'],
    });
  });

  it('эмнэлгийн цаг хоосон бол эхний салбарын цагийг авна', () => {
    expect(clinicHours({ hours: {}, branches: [branch] })).toEqual(branch.hours);
    expect(clinicHours({ hours: {}, branches: [] })).toEqual({});
  });
});

describe('Одоо ажиллаж байна уу', () => {
  const hours = { mon: ['09:00', '18:00'], sat: ['10:00', '14:00'] } as const;
  it('ажлын цагт нээлттэй (Улаанбаатарын цагаар)', () => {
    // 2026-12-14 is a Monday; 01:00 UTC is 09:00 in Ulaanbaatar.
    expect(isOpenAt(hours, new Date('2026-12-14T01:00:00Z'))).toBe(true);
    expect(isOpenAt(hours, new Date('2026-12-14T09:59:00Z'))).toBe(true);
  });
  it('ажлын бус цаг, амралтын өдөр хаалттай', () => {
    expect(isOpenAt(hours, new Date('2026-12-14T00:59:00Z'))).toBe(false);
    expect(isOpenAt(hours, new Date('2026-12-14T10:00:00Z'))).toBe(false);
    // Tuesday has no hours.
    expect(isOpenAt(hours, new Date('2026-12-15T03:00:00Z'))).toBe(false);
    expect(isOpenAt({}, new Date('2026-12-14T03:00:00Z'))).toBe(false);
  });
});

describe('Ажиллах цаг англиар', () => {
  it('өдрийн нэр англиар, амралтын өдөр "closed"', () => {
    const hours = { mon: ['09:00', '18:00'], tue: ['09:00', '18:00'] } as const;
    expect(hoursLines(hours, 'en')).toEqual(['Mon–Tue 09:00–18:00', 'Wed, Thu, Fri, Sat, Sun: closed']);
  });
});
