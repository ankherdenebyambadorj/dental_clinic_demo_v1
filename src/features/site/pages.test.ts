import { describe, expect, it } from 'vitest';
import { clinicHours, hoursLines, pageOf, SITE_PAGES } from './pages';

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
    ]);
  });

  it('вэбсайтын хаяг /app, /doctor аппын service worker-ийн хүрээнд орохгүй', () => {
    // A service worker scope is a plain prefix: "/doctor" also covers "/doctors".
    for (const { path } of SITE_PAGES) {
      expect(path.startsWith('/app') || path.startsWith('/doctor')).toBe(false);
    }
  });

  it('мэдэгдэхгүй хаяг "олдсонгүй" хуудас', () => {
    expect(pageOf('/nope')).toBe('not-found');
    expect(pageOf('/services/x')).toBe('not-found');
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
