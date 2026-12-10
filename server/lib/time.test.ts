import { describe, expect, it } from 'vitest';
import { clinicDayRange, zonedParts, zonedToUtc } from './time';

describe('Цагийн бүс', () => {
  it('Улаанбаатарын цагийг UTC руу хөрвүүлнэ (+08:00)', () => {
    expect(zonedToUtc('2026-12-14', 9 * 60).toISOString()).toBe('2026-12-14T01:00:00.000Z');
  });

  it('UTC-ээс орон нутгийн өдөр, гарагийг гаргана', () => {
    const p = zonedParts(new Date('2026-12-13T17:30:00Z'));
    expect(p).toEqual({ date: '2026-12-14', minutes: 90, weekday: 'mon' });
  });

  it('өдрийн хүрээ', () => {
    const r = clinicDayRange(new Date('2026-12-14T05:00:00Z'));
    expect(r.start.toISOString()).toBe('2026-12-13T16:00:00.000Z');
    expect(r.end.toISOString()).toBe('2026-12-14T16:00:00.000Z');
  });
});
