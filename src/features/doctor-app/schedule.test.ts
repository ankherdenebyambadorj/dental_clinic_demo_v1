import { describe, expect, it } from 'vitest';
import { dayTimeline, filterPatients, minutesLabel, nextPatient } from './schedule';
import type { DoctorAppointment } from './types';

const appt = (id: string, start: string, end: string, status: DoctorAppointment['status']): DoctorAppointment => ({
  id,
  startsAt: start,
  endsAt: end,
  status,
  patientId: `p-${id}`,
  patientName: `Туршилт ${id}`,
  allergy: '',
  serviceName: 'Ломбо',
  roomName: '101',
  visitId: null,
  visitStatus: null,
});
const NOW = new Date('2026-12-14T03:00:00Z');

describe('Дараагийн өвчтөн', () => {
  it('үзлэгт байгаа өвчтөнийг эхэлж, дараа нь ирсэн өвчтөнийг харуулна', () => {
    const list = [
      appt('a', '2026-12-14T02:00:00Z', '2026-12-14T02:30:00Z', 'confirmed'),
      appt('b', '2026-12-14T04:00:00Z', '2026-12-14T04:30:00Z', 'arrived'),
      appt('c', '2026-12-14T05:00:00Z', '2026-12-14T05:30:00Z', 'in_treatment'),
    ];
    expect(nextPatient(list, NOW)?.id).toBe('c');
    expect(nextPatient(list.slice(0, 2), NOW)?.id).toBe('b');
  });

  it('дууссан, цуцалсан, өнгөрсөн цагийг алгасна', () => {
    const list = [
      appt('a', '2026-12-14T01:00:00Z', '2026-12-14T01:30:00Z', 'done'),
      appt('b', '2026-12-14T02:00:00Z', '2026-12-14T02:30:00Z', 'confirmed'),
      appt('c', '2026-12-14T04:00:00Z', '2026-12-14T04:30:00Z', 'cancelled'),
      appt('d', '2026-12-14T05:00:00Z', '2026-12-14T05:30:00Z', 'requested'),
    ];
    expect(nextPatient(list, NOW)?.id).toBe('d');
    expect(nextPatient(list.slice(0, 3), NOW)).toBeNull();
  });
});

describe('Өдрийн хуваарь', () => {
  it('цаг ба сул завсрыг цагийн дарааллаар жагсаана', () => {
    const items = dayTimeline(
      [appt('a', '2026-12-14T02:00:00Z', '2026-12-14T02:30:00Z', 'confirmed')],
      [
        { start: '09:00', end: '10:00', minutes: 60 },
        { start: '10:30', end: '12:00', minutes: 90 },
      ],
      () => '10:00',
    );
    expect(items.map((i) => `${i.kind}@${i.at}`)).toEqual(['gap@09:00', 'appointment@10:00', 'gap@10:30']);
  });

  it('минутыг цаг, минутаар бичнэ', () => {
    expect(minutesLabel(90)).toBe('1ц 30мин');
    expect(minutesLabel(45)).toBe('45мин');
    expect(minutesLabel(120)).toBe('2ц');
  });
});

describe('Өвчтөн хайх', () => {
  const list = [
    { id: '1', fullName: 'Туршилт Бат', phone: '99110011', birthDate: null, allergy: '' },
    { id: '2', fullName: 'Туршилт Сараа', phone: '99110022', birthDate: null, allergy: 'Пенициллин' },
  ];
  it('нэрийн хэсэг, том жижиг үсэг харгалзахгүй', () => {
    expect(filterPatients(list, 'сараа').map((p) => p.id)).toEqual(['2']);
  });
  it('утасны дугаараар олно, олдохгүй бол хоосон', () => {
    expect(filterPatients(list, '0011').map((p) => p.id)).toEqual(['1']);
    expect(filterPatients(list, 'Дорж')).toEqual([]);
    expect(filterPatients(list, ' ')).toHaveLength(2);
  });
});
