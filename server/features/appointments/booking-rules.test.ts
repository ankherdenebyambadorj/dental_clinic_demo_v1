import { describe, expect, it } from 'vitest';
import { checkSlotTime, effectiveDoctorDay, type DoctorDay } from './booking-rules';
import { zonedToUtc } from '../../lib/time';

const hours = {
  mon: ['09:00', '18:00'],
  tue: ['09:00', '18:00'],
  wed: ['09:00', '18:00'],
  thu: ['09:00', '18:00'],
  fri: ['09:00', '18:00'],
  sat: ['10:00', '15:00'],
  sun: ['09:00', '18:00'],
} as Record<string, [string, string]>;

// 2026-12-14 is a Monday, 2026-12-19 Saturday, 2026-12-20 Sunday (Ulaanbaatar).
const at = (date: string, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return zonedToUtc(date, h * 60 + m);
};
const now = at('2026-12-10', '12:00');

function check(date: string, from: string, to: string, doctorDay: DoctorDay | null = null) {
  return checkSlotTime({ startsAt: at(date, from), endsAt: at(date, to), now, openingHours: hours, doctorDay });
}

describe('Цаг захиалгын дүрэм (1)', () => {
  it('ажлын цагт багтсан ирээдүйн цагийг зөвшөөрнө', () => {
    expect(check('2026-12-14', '09:00', '09:30')).toBeNull();
    expect(check('2026-12-14', '17:30', '18:00')).toBeNull();
  });

  it('өнгөрсөн цагийг татгалзана', () => {
    expect(check('2026-12-10', '11:00', '11:30')).toBe('in_past');
  });

  it('ням гарагт хаалттай, цагийн хуваарьт байсан ч татгалзана', () => {
    expect(check('2026-12-20', '10:00', '10:30')).toBe('sunday');
  });

  it('салбарын ажлын цагаас гадуур бол татгалзана', () => {
    expect(check('2026-12-14', '08:30', '09:30')).toBe('outside_hours');
    expect(check('2026-12-14', '17:45', '18:15')).toBe('outside_hours');
    expect(check('2026-12-19', '15:00', '15:30')).toBe('outside_hours');
  });

  it('хуваарьгүй өдөр салбар хаалттай', () => {
    const { mon: _mon, ...noMonday } = hours;
    void _mon;
    expect(
      checkSlotTime({
        startsAt: at('2026-12-14', '10:00'),
        endsAt: at('2026-12-14', '10:30'),
        now,
        openingHours: noMonday,
        doctorDay: null,
      }),
    ).toBe('branch_closed');
  });

  it('эмчийн амралтын өдөр татгалзана', () => {
    expect(check('2026-12-14', '10:00', '10:30', { isDayOff: true, startTime: null, endTime: null })).toBe(
      'doctor_day_off',
    );
  });

  it('эмчийн тусгай ажлын цагт багтсан бол зөвшөөрч, гадуур бол татгалзана', () => {
    const day = { isDayOff: false, startTime: '13:00:00', endTime: '16:00:00' };
    expect(check('2026-12-14', '13:00', '14:00', day)).toBeNull();
    expect(check('2026-12-14', '12:30', '13:30', day)).toBe('outside_doctor_hours');
  });

  it('эхлэх цаг дуусах цагаас өмнө байх ёстой', () => {
    expect(check('2026-12-14', '10:00', '10:00')).toBe('invalid_range');
  });
});

describe('Эмчийн тухайн өдрийн хуваарь', () => {
  const week = { mon: ['09:00', '13:00'] as [string, string] };
  it('огноотой мөр долоо хоногийн хуваариас давуу', () => {
    const off = { isDayOff: true, startTime: null, endTime: null };
    expect(effectiveDoctorDay(off, week, 'mon')).toBe(off);
  });
  it('долоо хоногийн хуваарьт байгаа өдөр тэр цагийг өгнө', () => {
    expect(effectiveDoctorDay(null, week, 'mon')).toEqual({ isDayOff: false, startTime: '09:00', endTime: '13:00' });
  });
  it('хуваарьт байхгүй гараг амралтын өдөр', () => {
    expect(effectiveDoctorDay(null, week, 'tue')?.isDayOff).toBe(true);
  });
  it('хуваарь хоосон бол салбарын цаг үйлчилнэ', () => {
    expect(effectiveDoctorDay(null, {}, 'tue')).toBeNull();
  });
});

describe('Нийтийн амралтын өдөр', () => {
  it('амралтын өдөр ажлын цагт ч захиалахгүй; бусад өдөр зөвшөөрнө', () => {
    const slot = { startsAt: at('2026-12-14', '10:00'), endsAt: at('2026-12-14', '10:30'), now, openingHours: hours };
    expect(checkSlotTime({ ...slot, doctorDay: null, holiday: true })).toBe('holiday');
    expect(checkSlotTime({ ...slot, doctorDay: null, holiday: false })).toBeNull();
  });
});
