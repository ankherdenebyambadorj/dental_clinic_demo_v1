import { describe, expect, it } from 'vitest';
import { lateness } from './lateness';

const now = new Date('2026-12-14T02:20:00Z');
const base = { startsAt: '2026-12-14T02:00:00Z', arrivedAt: null as string | null };

describe('Хоцорсон, хүлээсэн хугацаа', () => {
  it('цаг нь өнгөрсөн, ирээгүй өвчтөнийг хоцорсон гэнэ', () => {
    expect(lateness({ ...base, status: 'confirmed' }, now)).toEqual({ kind: 'late', minutes: 20 });
    expect(lateness({ ...base, status: 'requested' }, now)).toEqual({ kind: 'late', minutes: 20 });
  });

  it('ирсэн өвчтөний хүлээсэн минутыг ирсэн цагаас тоолно', () => {
    expect(lateness({ ...base, status: 'arrived', arrivedAt: '2026-12-14T02:05:00Z' }, now)).toEqual({
      kind: 'waiting',
      minutes: 15,
    });
  });

  it('цаг болоогүй, өрөөнд орсон, дууссан, цуцлагдсан бол юу ч харуулахгүй', () => {
    expect(lateness({ ...base, status: 'confirmed', startsAt: '2026-12-14T03:00:00Z' }, now)).toBeNull();
    for (const status of ['in_treatment', 'done', 'cancelled'] as const) {
      expect(lateness({ ...base, status }, now)).toBeNull();
    }
  });
});
