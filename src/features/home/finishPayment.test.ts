import { describe, expect, it } from 'vitest';
import { finishBody, parseAmount } from './finishPayment';

describe('Дуусгахдаа төлбөр авах', () => {
  it('мөнгөн дүнг таслал, ₮-тэй бичсэн ч уншина', () => {
    expect(parseAmount('50,000₮')).toBe(50_000);
    expect(parseAmount(' 20 000 ')).toBe(20_000);
    expect(parseAmount('')).toBeNaN();
  });

  it('төлбөрийн хэлбэр, дүнтэй бол төлбөр илгээнэ; «Дараа төлнө» бол хоосон', () => {
    expect(finishBody({ method: 'cash', amount: '50,000' }, 50_000)).toEqual({
      body: { payment: { method: 'cash', amount: 50_000 } },
    });
    expect(finishBody('later', 50_000)).toEqual({ body: {} });
  });

  it('хэлбэр сонгоогүй, 0 эсвэл нэхэмжлэхээс их дүнг илгээхгүй, яах ёстойг хэлнэ', () => {
    expect(finishBody({ method: null, amount: '1000' }, 50_000).error).toMatch(/Бэлэн, Карт эсвэл Данс/);
    expect(finishBody({ method: 'card', amount: '0' }, 50_000).error).toMatch(/1₮/);
    expect(finishBody({ method: 'card', amount: '60000' }, 50_000).error).toMatch(/50,000₮/);
  });
});
