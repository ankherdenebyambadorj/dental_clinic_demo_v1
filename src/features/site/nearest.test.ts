import { describe, expect, it } from 'vitest';
import { fromPriceText, nearestText } from './nearest';

describe('Вэбсайтын үнэ ба ойрын цагийн бичиглэл', () => {
  it('эхлэх үнийг "-аас эхлэх" гэж бичнэ, үнэгүйг тусад нь', () => {
    expect(fromPriceText(80000)).toBe('80,000₮-аас эхлэх');
    expect(fromPriceText(0)).toBe('Үнэгүй');
  });

  it('өнөөдөр, маргааш эсвэл огноогоор ойрын цагийг бичнэ', () => {
    const now = new Date('2026-12-14T00:30:00Z'); // 08:30 in Ulaanbaatar
    expect(nearestText('2026-12-14T02:00:00Z', now)).toBe('Өнөөдөр 10:00');
    expect(nearestText('2026-12-15T01:30:00Z', now)).toBe('Маргааш 09:30');
    expect(nearestText('2026-12-17T06:00:00Z', now)).toBe('2026.12.17 14:00');
  });
});
