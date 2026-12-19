import { describe, expect, it } from 'vitest';
import type { DayAppointment } from '../../lib/types';
import { rightNow, roomLabel, seenToday } from './adminDay';

const base: DayAppointment = {
  id: 'a1',
  branchId: 'b',
  roomId: 'r1',
  doctorId: 'd1',
  patientId: 'p1',
  serviceId: 's1',
  startsAt: '2026-12-14T02:00:00.000Z',
  endsAt: '2026-12-14T02:30:00.000Z',
  status: 'confirmed',
  source: 'staff',
  noShow: false,
  cancelReason: null,
  informNeeded: false,
  arrivedAt: null,
  callResult: null,
  patientName: 'Туршилт Болд',
  patientPhone: '99000001',
  allergy: '',
  serviceName: 'Шүдний ломбо',
  price: 50000,
  doctorName: 'Демо Эмч Болд',
  roomName: '101',
  visitId: null,
  visitStartedAt: null,
  visitFinishedAt: null,
  invoiceId: null,
};

const visit = (id: string, startedAt: string, extra: Partial<DayAppointment> = {}): DayAppointment => ({
  ...base,
  id,
  visitId: `v-${id}`,
  visitStartedAt: startedAt,
  status: 'in_treatment',
  ...extra,
});

describe('Админы өдрийн тойм', () => {
  it('өнөөдөр үзсэн: эмч, өвчтөн, өрөө, эхэлсэн цагаар эрэмбэлэгдэнэ; үзлэг эхлээгүйг оруулахгүй', () => {
    const rows = seenToday([
      visit('b', '2026-12-14T03:00:00.000Z', { status: 'done', visitFinishedAt: '2026-12-14T03:25:00.000Z' }),
      base,
      visit('a', '2026-12-14T02:05:00.000Z', { roomName: '102', doctorName: 'Демо Эмч Сарнай' }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(['a', 'b']);
    expect(rows[0]).toMatchObject({ doctorName: 'Демо Эмч Сарнай', roomName: '102', visitFinishedAt: null });
    expect(rows[1]).toMatchObject({ visitFinishedAt: '2026-12-14T03:25:00.000Z' });
  });

  it('одоо: зөвхөн үзлэг явагдаж буй (дуусаагүй) хүмүүс', () => {
    const now = rightNow([
      visit('a', '2026-12-14T02:05:00.000Z'),
      visit('b', '2026-12-14T01:00:00.000Z', { status: 'done', visitFinishedAt: '2026-12-14T01:30:00.000Z' }),
      { ...base, id: 'c', status: 'arrived' },
    ]);
    expect(now.map((r) => r.id)).toEqual(['a']);
  });
});

describe('Өрөөний нэр', () => {
  it('"101" бол "101 өрөө", нэрэнд өрөө үг байвал давтахгүй', () => {
    expect(roomLabel('101')).toBe('101 өрөө');
    expect(roomLabel('E2E эмчийн өрөө')).toBe('E2E эмчийн өрөө');
    expect(roomLabel('Хүүхдийн Өрөө')).toBe('Хүүхдийн Өрөө');
  });
});
