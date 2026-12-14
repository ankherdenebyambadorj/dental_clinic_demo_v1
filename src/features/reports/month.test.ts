import { describe, expect, it } from 'vitest';
import { lastMonth } from './month';

describe('Өмнөх сар', () => {
  it('1-р сард өмнөх оны 12-р сар', () => {
    expect(lastMonth('2027-01-15')).toBe('2026-12');
    expect(lastMonth('2026-12-14')).toBe('2026-11');
  });
});
