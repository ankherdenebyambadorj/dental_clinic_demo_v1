import { describe, expect, it } from 'vitest';
import { isCallDue, parseLeadMinutes } from './call-reminders';
import { zonedToUtc } from '../../lib/time';

const now = zonedToUtc('2026-12-14', 10 * 60); // Monday 10:00 Ulaanbaatar
const plus = (m: number) => new Date(now.getTime() + m * 60_000);
const base = { status: 'confirmed' as const, calledAt: null, snoozedUntil: null };

describe('Дуудлагын сануулга (5)', () => {
  it('удахгүй эхлэх баталгаажсан болон хүсэлттэй цагийг харуулна', () => {
    expect(isCallDue({ ...base, startsAt: plus(8) }, now, 10)).toBe(true);
    expect(isCallDue({ ...base, status: 'requested', startsAt: plus(10) }, now, 10)).toBe(true);
  });

  it('урьдчилах хугацаанаас хол байвал харуулахгүй', () => {
    expect(isCallDue({ ...base, startsAt: plus(11) }, now, 10)).toBe(false);
    expect(isCallDue({ ...base, startsAt: plus(25) }, now, 30)).toBe(true);
  });

  it('залгасан, түр хойшлуулсан, ирсэн цагийг харуулахгүй', () => {
    expect(isCallDue({ ...base, startsAt: plus(5), calledAt: plus(-1) }, now, 10)).toBe(false);
    expect(isCallDue({ ...base, startsAt: plus(5), snoozedUntil: plus(3) }, now, 10)).toBe(false);
    expect(isCallDue({ ...base, startsAt: plus(5), snoozedUntil: plus(-1) }, now, 10)).toBe(true);
    expect(isCallDue({ ...base, status: 'arrived', startsAt: plus(5) }, now, 10)).toBe(false);
  });

  it('эхэлчихсэн цагийг харуулахгүй', () => {
    expect(isCallDue({ ...base, startsAt: plus(-1) }, now, 10)).toBe(false);
  });

  it('зөвхөн өнөөдрийн цаг', () => {
    const late = zonedToUtc('2026-12-14', 23 * 60 + 55);
    const tomorrow = zonedToUtc('2026-12-15', 0 * 60 + 5);
    expect(isCallDue({ ...base, startsAt: tomorrow }, late, 30)).toBe(false);
  });

  it('урьдчилах хугацаа зөвхөн 5, 10, 15, 30 байна', () => {
    expect(parseLeadMinutes('15', 10)).toBe(15);
    expect(parseLeadMinutes(undefined, 10)).toBe(10);
    expect(() => parseLeadMinutes('20', 10)).toThrow();
  });
});
