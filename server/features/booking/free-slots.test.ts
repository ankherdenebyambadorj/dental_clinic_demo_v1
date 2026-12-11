import { describe, expect, it } from 'vitest';
import { zonedToUtc } from '../../lib/time';
import { computeFreeSlots, type FreeSlotInput } from './free-slots';

const HOURS = { mon: ['09:00', '12:00'], sat: ['10:00', '12:00'] } as Record<string, [string, string]>;
const at = (date: string, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return zonedToUtc(date, h * 60 + m);
};
const MONDAY = '2026-12-14';

function input(overrides: Partial<FreeSlotInput> = {}): FreeSlotInput {
  return {
    date: MONDAY,
    now: at('2026-12-13', '08:00'),
    serviceMinutes: 30,
    openingHours: HOURS,
    doctors: [{ id: 'd1', day: null, busy: [] }],
    rooms: [{ busy: [] }],
    ...overrides,
  };
}
const times = (i: FreeSlotInput) => computeFreeSlots(i).map((s) => s.time);

describe('Сул цаг тооцоолох', () => {
  it('ажлын цагт 15 минут тутам, үйлчилгээ хаахаас өмнө дуусах цагуудыг өгнө', () => {
    const t = times(input());
    expect(t[0]).toBe('09:00');
    expect(t.at(-1)).toBe('11:30');
    expect(t).toHaveLength(11);
  });

  it('эмч завгүй цагийг хасна', () => {
    const busy = [{ startsAt: at(MONDAY, '10:00'), endsAt: at(MONDAY, '10:30') }];
    const t = times(input({ doctors: [{ id: 'd1', day: null, busy }] }));
    expect(t).not.toContain('09:45');
    expect(t).not.toContain('10:00');
    expect(t).not.toContain('10:15');
    expect(t).toContain('09:30');
    expect(t).toContain('10:30');
  });

  it('нэг эмч завгүй ч нөгөө эмч сул бол цагийг харуулна', () => {
    const busy = [{ startsAt: at(MONDAY, '10:00'), endsAt: at(MONDAY, '10:30') }];
    const t = times(
      input({
        doctors: [
          { id: 'd1', day: null, busy },
          { id: 'd2', day: null, busy: [] },
        ],
      }),
    );
    expect(t).toContain('10:00');
  });

  it('сул өрөө байхгүй бол цагийг харуулахгүй', () => {
    const busy = [{ startsAt: at(MONDAY, '09:00'), endsAt: at(MONDAY, '12:00') }];
    expect(times(input({ rooms: [{ busy }] }))).toEqual([]);
    expect(times(input({ rooms: [] }))).toEqual([]);
  });

  it('эмч амралттай өдөр цаг өгөхгүй, эмчийн ажлын цагийг баримтална', () => {
    expect(
      times(input({ doctors: [{ id: 'd1', day: { isDayOff: true, startTime: null, endTime: null }, busy: [] }] })),
    ).toEqual([]);
    const t = times(
      input({
        doctors: [{ id: 'd1', day: { isDayOff: false, startTime: '10:00:00', endTime: '11:00:00' }, busy: [] }],
      }),
    );
    expect(t).toEqual(['10:00', '10:15', '10:30']);
  });

  it('өнгөрсөн цаг, ням гараг, хаалттай өдрийг өгөхгүй', () => {
    expect(times(input({ now: at(MONDAY, '10:05') }))[0]).toBe('10:15');
    expect(times(input({ date: '2026-12-20' }))).toEqual([]);
    expect(times(input({ date: '2026-12-15' }))).toEqual([]);
  });

  it('эмчгүй бол цаг өгөхгүй', () => {
    expect(times(input({ doctors: [] }))).toEqual([]);
  });

  it('цаг бүр UTC ISO хугацаатай', () => {
    const [first] = computeFreeSlots(input());
    expect(first.startsAt).toBe(at(MONDAY, '09:00').toISOString());
  });
});
