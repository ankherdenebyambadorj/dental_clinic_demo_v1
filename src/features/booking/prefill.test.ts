import { describe, expect, it } from 'vitest';
import type { BookingOptions } from './flow';
import { bookHref, prefillFromQuery } from './prefill';

const hours = { mon: ['09:00', '18:00'] as [string, string] };
const options: BookingOptions = {
  branches: [
    { id: 'b1', name: 'Төв', address: '', phone: null, hours },
    { id: 'b2', name: 'Зүүн', address: '', phone: null, hours },
  ],
  services: [{ id: 's1', name: 'Ломбо', minutes: 30, price: 50000 }],
  doctors: [{ id: 'd1', fullName: 'Эмч', branchId: 'b2', photoUrl: null, qualifications: '', experienceYears: null }],
};

describe('Вэбсайтаас /book руу сонголт дамжуулах', () => {
  it('үйлчилгээ сонгосон бол салбарын асуултаас эхэлж, үйлчилгээг алгасна', () => {
    const r = prefillFromQuery('?service=s1', options);
    expect(r.draft.serviceId).toBe('s1');
    expect(r.step).toBe('branch');
  });

  it('эмч сонгосон бол салбар нь тодорхой, үйлчилгээний асуултаас эхэлнэ', () => {
    const r = prefillFromQuery('?doctor=d1', options);
    expect(r.draft).toMatchObject({ branchId: 'b2', doctorId: 'd1' });
    expect(r.step).toBe('service');
  });

  it('эмч ба үйлчилгээ хоёулаа бол шууд өдөр сонгоно', () => {
    expect(prefillFromQuery('?service=s1&doctor=d1', options).step).toBe('date');
  });

  it('буруу эсвэл хуучирсан утгыг үл тоомсорлоно', () => {
    const r = prefillFromQuery('?service=zzz&doctor=nope', options);
    expect(r.draft.serviceId).toBeNull();
    expect(r.draft.doctorId).toBeNull();
    expect(r.step).toBe('branch');
  });

  it('холбоос үүсгэнэ', () => {
    expect(bookHref({ service: 's1' })).toBe('/book?service=s1');
    expect(bookHref({ doctor: 'd1' })).toBe('/book?doctor=d1');
    expect(bookHref({})).toBe('/book');
  });

  it('эмчийн хуудаснаас сонгосон нээлттэй өдөр дамжиж, цагийн асуултаас эхэлнэ', () => {
    const r = prefillFromQuery('?service=s1&doctor=d1&date=2026-12-21', options);
    expect(r.draft.date).toBe('2026-12-21');
    expect(r.step).toBe('time');
    expect(bookHref({ service: 's1', doctor: 'd1', date: '2026-12-21' })).toBe(
      '/book?service=s1&doctor=d1&date=2026-12-21',
    );
  });

  it('салбар хаалттай өдөр эсвэл буруу огноо дамжихгүй', () => {
    expect(prefillFromQuery('?service=s1&doctor=d1&date=2026-12-22', options).draft.date).toBeNull();
    expect(prefillFromQuery('?service=s1&doctor=d1&date=tomorrow', options).draft.date).toBeNull();
  });
});
