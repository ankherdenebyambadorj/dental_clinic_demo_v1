import { describe, expect, it } from 'vitest';
import { isFdiTooth } from './fdi';

describe('FDI шүдний дугаар', () => {
  it('байнгын болон сүүн шүдийг зөвшөөрнө', () => {
    for (const n of [11, 18, 21, 36, 48, 51, 55, 85]) expect(isFdiTooth(n)).toBe(true);
  });
  it('буруу дугаарыг татгалзана', () => {
    for (const n of [10, 19, 49, 56, 86, 91, 0, 11.5]) expect(isFdiTooth(n)).toBe(false);
  });
});
