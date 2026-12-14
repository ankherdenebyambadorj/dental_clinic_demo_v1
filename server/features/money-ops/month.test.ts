import { describe, expect, it } from 'vitest';
import { zonedToUtc } from '../../lib/time';
import { monthIsOver, monthOf, nextMonth, previousMonth } from './month';

describe('Сарын тооцоо', () => {
  it('дараах, өмнөх сар оны заагийг давна', () => {
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(previousMonth('2027-01')).toBe('2026-12');
    expect(nextMonth('2026-09')).toBe('2026-10');
  });

  it('Улаанбаатарын цагаар сар дууссан эсэх', () => {
    // 2026-12-01 00:30 in Ulaanbaatar is still 2026-11-30 in UTC.
    const justAfter = zonedToUtc('2026-12-01', 30);
    expect(monthOf(justAfter)).toBe('2026-12');
    expect(monthIsOver('2026-11', justAfter)).toBe(true);
    expect(monthIsOver('2026-12', justAfter)).toBe(false);
  });
});
