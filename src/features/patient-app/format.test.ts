import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime, formatMoney, formatTime, openDates, weekdayLabel } from './format';

describe('Харуулах формат', () => {
  it('огноо, цаг Улаанбаатарын цагаар, 24 цагийн', () => {
    expect(formatDateTime('2026-12-04T17:30:00Z')).toBe('2026.12.05 01:30');
    expect(formatDate('2026-12-05T06:00:00Z')).toBe('2026.12.05');
    expect(formatTime('2026-12-05T06:05:00Z')).toBe('14:05');
  });

  it('мөнгө бүхэл төгрөг', () => {
    expect(formatMoney(150000)).toBe('150,000₮');
    expect(formatMoney(0)).toBe('0₮');
  });

  it('гарагийн нэр', () => {
    expect(weekdayLabel('2026-12-14')).toBe('Даваа');
    expect(weekdayLabel('2026-12-20')).toBe('Ням');
  });

  it('нээлттэй өдрүүд: ням ба амралтын өдрийг алгасна', () => {
    const hours = { mon: 1, tue: 1, wed: 1, thu: 1, fri: 1 };
    expect(openDates(new Date('2026-12-17T01:00:00Z'), 5, hours)).toEqual(['2026-12-17', '2026-12-18', '2026-12-21']);
  });
});
