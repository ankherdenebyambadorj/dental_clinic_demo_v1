import { describe, expect, it } from 'vitest';
import { payFor } from './pay.service';

describe('Эмчийн цалингийн томъёо', () => {
  it('орлогын хувь дээр ирцийн цагийн хөлс нэмэгдэнэ, бүхэл төгрөг', () => {
    expect(payFor({ revenue: 100_000, commissionPercent: 30, minutes: 600, hourlyRate: 5_000 })).toEqual({
      commission: 30_000,
      hourlyPay: 50_000,
      total: 80_000,
    });
    expect(payFor({ revenue: 33_333, commissionPercent: 10, minutes: 25, hourlyRate: 1_000 }).total).toBe(3_333 + 417);
  });

  it('буцаалтаар сөрөг болсон орлогоос шимтгэл хасахгүй', () => {
    expect(payFor({ revenue: -50_000, commissionPercent: 30, minutes: 0, hourlyRate: 0 }).total).toBe(0);
  });
});
