import { describe, expect, it } from 'vitest';
import { icsEvent } from './ics';

describe('Календарьт нэмэх (.ics)', () => {
  it('UTC цагтай, үргэлжлэх хугацаатай нэг үйл явдал үүсгэнэ', () => {
    const text = icsEvent({
      uid: 'abc',
      startsAt: '2026-12-15T02:00:00.000Z',
      minutes: 45,
      title: 'Шүдний ломбо',
      location: 'Демо гудамж 1',
      now: new Date('2026-12-14T00:00:00Z'),
    });
    expect(text).toContain('BEGIN:VCALENDAR');
    expect(text).toContain('DTSTART:20261215T020000Z');
    expect(text).toContain('DTEND:20261215T024500Z');
    expect(text).toContain('SUMMARY:Шүдний ломбо');
    expect(text).toContain('UID:abc');
    expect(text.split('\r\n').length).toBeGreaterThan(8);
  });

  it('таслал, цэгтэй таслалыг escape хийнэ', () => {
    const text = icsEvent({
      uid: 'x',
      startsAt: '2026-12-15T02:00:00.000Z',
      minutes: 15,
      title: 'Үзлэг; зөвлөгөө',
      location: 'Демо гудамж 1, 2 давхар',
      now: new Date('2026-12-14T00:00:00Z'),
    });
    expect(text).toContain('SUMMARY:Үзлэг\\; зөвлөгөө');
    expect(text).toContain('LOCATION:Демо гудамж 1\\, 2 давхар');
  });
});
