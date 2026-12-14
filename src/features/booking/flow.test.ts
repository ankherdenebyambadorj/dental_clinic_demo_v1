import { describe, expect, it } from 'vitest';
import {
  ANY_DOCTOR,
  chooseBranch,
  chooseDate,
  chooseDoctor,
  chooseService,
  EMPTY_DRAFT,
  nextStep,
  type BookingOptions,
  type Draft,
} from './flow';

const HOURS = { mon: ['09:00', '18:00'], sat: ['10:00', '15:00'] } as Record<string, [string, string]>;
const OPTIONS: BookingOptions = {
  branches: [
    { id: 'b1', name: 'Төв', address: '', phone: null, hours: HOURS },
    { id: 'b2', name: 'Зүүн', address: '', phone: null, hours: { mon: ['10:00', '19:00'] } },
  ],
  services: [{ id: 's1', name: 'Ломбо', minutes: 30, price: 50000 }],
  doctors: [
    { id: 'd1', fullName: 'Эмч А', branchId: 'b1', photoUrl: null, qualifications: '', experienceYears: null },
    { id: 'd2', fullName: 'Эмч Б', branchId: 'b2', photoUrl: null, qualifications: '', experienceYears: null },
  ],
};
const SLOT = { startsAt: '2026-12-19T02:00:00.000Z', time: '10:00' };
// 2026-12-19 is a Saturday: open in b1, closed in b2.
const full: Draft = {
  branchId: 'b1',
  serviceId: 's1',
  doctorId: 'd1',
  date: '2026-12-19',
  slot: SLOT,
  fullName: 'Бат',
  phone: '88001122',
};

describe('Захиалгын алхам', () => {
  it('дараагийн хариулаагүй алхам руу шилжинэ, бүгд бөглөгдсөн бол баталгаажуулах руу', () => {
    expect(nextStep('branch', { ...EMPTY_DRAFT, branchId: 'b1' })).toBe('service');
    expect(nextStep('branch', full)).toBe('confirm');
    expect(nextStep('date', { ...full, slot: null })).toBe('time');
  });

  it('нэр, утас буруу бол хариулаагүйд тооцно', () => {
    expect(nextStep('time', { ...full, fullName: 'Б' })).toBe('name');
    expect(nextStep('name', { ...full, phone: '8800112' })).toBe('phone');
  });

  it('салбар солиход тохирохгүй эмч, өдөр, цагийг арилгана', () => {
    const d = chooseBranch(full, 'b2', OPTIONS);
    expect(d.doctorId).toBeNull();
    expect(d.date).toBeNull();
    expect(d.slot).toBeNull();
    expect(d.serviceId).toBe('s1');
    expect(d.fullName).toBe('Бат');
  });

  it('салбар солиход "Аль ч эмч" болон нээлттэй өдөр үлдэнэ', () => {
    const d = chooseBranch({ ...full, doctorId: ANY_DOCTOR, date: '2026-12-21' }, 'b2', OPTIONS);
    expect(d.doctorId).toBe(ANY_DOCTOR);
    expect(d.date).toBe('2026-12-21');
    expect(d.slot).toBeNull();
  });

  it('ижил сонголтыг дахин сонговол юу ч арилгахгүй', () => {
    expect(chooseBranch(full, 'b1', OPTIONS)).toEqual(full);
    expect(chooseService(full, 's1')).toEqual(full);
    expect(chooseDoctor(full, 'd1')).toEqual(full);
    expect(chooseDate(full, '2026-12-19')).toEqual(full);
  });

  it('үйлчилгээ, эмч, өдөр солиход зөвхөн цагийг арилгана', () => {
    expect(chooseService(full, 's2')).toEqual({ ...full, serviceId: 's2', slot: null });
    expect(chooseDoctor(full, ANY_DOCTOR)).toEqual({ ...full, doctorId: ANY_DOCTOR, slot: null });
    expect(chooseDate(full, '2026-12-21')).toEqual({ ...full, date: '2026-12-21', slot: null });
  });
});
