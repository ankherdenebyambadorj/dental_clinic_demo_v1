import { describe, expect, it } from 'vitest';
import { addDays, clinicInstant, date, dayLabel, dayWithWeekday, isoDay, money, time, weekdayShort } from './format';

describe('Формат', () => {
  it('мөнгийг 150,000₮ хэлбэрээр', () => {
    expect(money(150000)).toBe('150,000₮');
    expect(money(0)).toBe('0₮');
  });
  it('огноо, цагийг Улаанбаатарын цагаар', () => {
    const utc = '2026-12-05T01:30:00Z'; // 09:30 in Ulaanbaatar
    expect(date(utc)).toBe('2026.12.05');
    expect(time(utc)).toBe('09:30');
    expect(isoDay('2026-12-05T17:00:00Z')).toBe('2026-12-06');
  });
  it('өдөр нэмэх, гараг', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(dayLabel('2026-12-05')).toBe('2026.12.05');
    expect(weekdayShort('2026-12-13')).toBe('Ня');
  });
  it('хуудасны гарчгийн огноо гарагийн бүтэн нэртэй', () => {
    expect(dayWithWeekday('2026-12-21')).toBe('2026.12.21, Даваа');
    expect(dayWithWeekday('2026-12-27')).toBe('2026.12.27, Ням');
  });
  it('эмнэлгийн цагийг UTC агшин болгоно', () => {
    expect(clinicInstant('2026-12-05', '09:30').toISOString()).toBe('2026-12-05T01:30:00.000Z');
    expect(clinicInstant('2026-12-05', '24:00').toISOString()).toBe('2026-12-05T16:00:00.000Z');
    expect(time(clinicInstant('2026-12-05', '07:15'))).toBe('07:15');
  });
});
