import { describe, expect, it } from 'vitest';
import {
  clinicToday,
  donePhoneText,
  formatDate,
  formatMoney,
  upcomingDates,
  validateName,
  validatePhone,
} from './format';

const HOURS = { mon: ['09:00', '18:00'], sat: ['10:00', '15:00'] } as Record<string, [string, string]>;

describe('Захиалгын формат ба шалгалт', () => {
  it('нэр 2-оос доош тэмдэгттэй бол алдаа, 2 бол зөв', () => {
    expect(validateName(' Б ')).toMatch(/2 тэмдэгт/);
    expect(validateName('Бо')).toBeNull();
  });

  it('утас яг 8 оронтой тоо байна', () => {
    expect(validatePhone('8800112')).toMatch(/8 оронтой/);
    expect(validatePhone('880011223')).toMatch(/8 оронтой/);
    expect(validatePhone('8800-112')).toMatch(/8 оронтой/);
    expect(validatePhone('88001122')).toBeNull();
  });

  it('Улаанбаатарын цагаар өнөөдрийг олно', () => {
    expect(clinicToday(new Date('2026-12-14T17:30:00Z'))).toBe('2026-12-15');
  });

  it('ням гараг, хаалттай өдрийг алгасаж ойрын өдрүүдийг өгнө', () => {
    expect(upcomingDates('2026-12-14', HOURS, 3)).toEqual(['2026-12-14', '2026-12-19', '2026-12-21']);
  });

  it('огноо, мөнгийг монгол хэлбэрээр харуулна', () => {
    expect(formatDate('2026-12-05')).toBe('2026.12.05');
    expect(formatMoney(150000)).toBe('150,000₮');
  });

  it('дууссан дэлгэцэнд салбарын утас, эс бол эмнэлгийн утас, аль нь ч алга бол ерөнхий текст', () => {
    expect(donePhoneText('77001133', '77001122')).toBe('Ресепшн 77001133 дугаарт залгаж баталгаажуулна.');
    expect(donePhoneText(null, '77001122')).toBe('Ресепшн 77001122 дугаарт залгаж баталгаажуулна.');
    expect(donePhoneText(null, null)).toBe('Ресепшн тантай холбогдож баталгаажуулна.');
  });
});
