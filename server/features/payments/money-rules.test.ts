import { describe, expect, it } from 'vitest';
import { checkPaymentAmount, checkRefundAmount, invoiceBalance, parsePaymentMethod } from './money-rules';
import { formatTugrik } from '../../lib/money';

describe('Төлбөрийн дүрэм (3)', () => {
  it('үлдэгдэл = нийт - (төлсөн - буцаасан)', () => {
    expect(invoiceBalance({ total: 150_000, paid: 100_000, refunded: 20_000 })).toBe(70_000);
  });

  it('1-ээс үлдэгдэл хүртэлх бүхэл төгрөгийг зөвшөөрнө', () => {
    expect(checkPaymentAmount(1, 50_000)).toBeNull();
    expect(checkPaymentAmount(50_000, 50_000)).toBeNull();
  });

  it('0, сөрөг, бутархай, үлдэгдлээс их дүнг татгалзана', () => {
    expect(checkPaymentAmount(0, 50_000)).not.toBeNull();
    expect(checkPaymentAmount(-5, 50_000)).not.toBeNull();
    expect(checkPaymentAmount(10.5, 50_000)).not.toBeNull();
    expect(checkPaymentAmount(50_001, 50_000)).not.toBeNull();
    expect(checkPaymentAmount(1, 0)).not.toBeNull();
  });

  it('төлбөрийн хэлбэр: Бэлэн, Карт, Данс', () => {
    expect(parsePaymentMethod('cash')).toBe('cash');
    expect(parsePaymentMethod('Карт')).toBe('card');
    expect(parsePaymentMethod('Данс')).toBe('transfer');
    expect(parsePaymentMethod('QPay')).toBeNull();
  });

  it('буцаалт төлсөн дүнгээс өмнө буцаасныг хассанаас ихгүй', () => {
    expect(checkRefundAmount(30_000, 100_000, 70_000)).toBeNull();
    expect(checkRefundAmount(30_001, 100_000, 70_000)).not.toBeNull();
    expect(checkRefundAmount(0, 100_000, 0)).not.toBeNull();
  });

  it('мөнгийг 150,000₮ хэлбэрээр харуулна', () => {
    expect(formatTugrik(150000)).toBe('150,000₮');
  });
});
