import { formatDate, formatMoney } from './format';
import type { NextPayment } from './types';

/** "Дараагийн төлөлт: 2026.12.20 · 100,000₮", red when the date has passed. */
export function NextPaymentNote({ payment }: { payment: NextPayment }) {
  return (
    <p
      data-testid="next-payment"
      className={`mt-2 rounded-2xl px-3 py-2 text-sm ${payment.overdue ? 'bg-bad-bg text-bad-fg' : 'bg-white/45'}`}
    >
      {payment.overdue ? 'Хугацаа хэтэрсэн төлөлт' : 'Дараагийн төлөлт'}: <b>{formatDate(payment.dueDate)}</b> ·{' '}
      {formatMoney(payment.amount)}
    </p>
  );
}
