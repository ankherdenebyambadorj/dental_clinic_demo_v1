import { describe, expect, it } from 'vitest';
import { zonedToUtc } from '../../lib/time';
import { percentChange, previousRange } from './compare';

describe('Өмнөх үетэй харьцуулах', () => {
  it('өнөөдөр → өчигдөр, 7 хоног → өмнөх 7 хоног', () => {
    const start = zonedToUtc('2026-12-14', 0);
    const end = zonedToUtc('2026-12-15', 0);
    expect(previousRange('today', start, end)).toEqual({ start: zonedToUtc('2026-12-13', 0), end: start });
    const weekStart = zonedToUtc('2026-12-08', 0);
    expect(previousRange('week', weekStart, end)).toEqual({ start: zonedToUtc('2026-12-01', 0), end: weekStart });
  });

  it('сар → өмнөх сарын ижил урттай эхний өдрүүд', () => {
    const start = zonedToUtc('2026-12-01', 0);
    const end = zonedToUtc('2026-12-15', 0);
    expect(previousRange('month', start, end)).toEqual({
      start: zonedToUtc('2026-11-01', 0),
      end: zonedToUtc('2026-11-15', 0),
    });
  });

  it('хувийн өөрчлөлтийг бүхэл тоогоор; өмнөх 0 бол null', () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(50, 100)).toBe(-50);
    expect(percentChange(5, 0)).toBeNull();
  });
});
