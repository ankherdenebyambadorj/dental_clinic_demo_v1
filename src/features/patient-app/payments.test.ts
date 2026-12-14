import { describe, expect, it } from 'vitest';
import { soonestPayment } from './payments';

describe('Дараагийн төлөлт', () => {
  it('бүх нэхэмжлэхээс хамгийн ойрын огноог сонгоно', () => {
    expect(
      soonestPayment([
        { nextPayment: { dueDate: '2027-01-20', amount: 10, overdue: false } },
        { nextPayment: null },
        { nextPayment: { dueDate: '2026-12-20', amount: 20, overdue: false } },
      ]),
    ).toEqual({ dueDate: '2026-12-20', amount: 20, overdue: false });
  });
  it('хуваарьгүй бол хоосон', () => {
    expect(soonestPayment([{ nextPayment: null }])).toBeNull();
    expect(soonestPayment([])).toBeNull();
  });
});
