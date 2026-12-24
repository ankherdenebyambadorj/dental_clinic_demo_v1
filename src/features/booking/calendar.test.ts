import { describe, expect, it } from 'vitest';
import { rangeLabel, rangeOf, shift, weekStart } from './calendar';

describe('Захиалгын хуваарийн хугацаа', () => {
  it('7 хоног даваа гарагаас эхэлнэ', () => {
    expect(weekStart('2026-12-17')).toBe('2026-12-14');
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
  });

  it('сар бүтэн долоо хоногоор харагдана', () => {
    expect(rangeOf('month', '2026-12-17')).toEqual({ from: '2026-11-30', days: 35 });
    expect(rangeOf('month', '2027-02-10')).toEqual({ from: '2027-02-01', days: 28 });
    expect(rangeOf('month', '2026-02-10')).toEqual({ from: '2026-01-26', days: 35 });
    expect(rangeOf('week', '2026-12-17')).toEqual({ from: '2026-12-14', days: 7 });
    expect(rangeOf('day', '2026-12-17')).toEqual({ from: '2026-12-17', days: 1 });
  });

  it('‹ › өдөр, 7 хоног, сараар шилжинэ', () => {
    expect(shift('day', '2026-12-31', 1)).toBe('2027-01-01');
    expect(shift('week', '2026-12-17', -1)).toBe('2026-12-10');
    expect(shift('month', '2026-12-31', 1)).toBe('2027-01-01');
    expect(shift('month', '2026-01-15', -1)).toBe('2025-12-01');
  });

  it('гарчиг', () => {
    expect(rangeLabel('day', '2026-12-14')).toBe('Да 2026.12.14');
    expect(rangeLabel('week', '2026-12-17')).toBe('2026.12.14 – 12.20');
    expect(rangeLabel('month', '2026-12-17')).toBe('2026 оны 12-р сар');
  });
});
