import type { PaymentMethod } from '../../db/schema';
import { formatTugrik } from '../../lib/money';

export function invoiceBalance(x: { total: number; paid: number; refunded: number }): number {
  return x.total - (x.paid - x.refunded);
}

/** Rule 3: whole tugriks from 1 to the balance. Returns a Mongolian refusal or null. */
export function checkPaymentAmount(amount: number, balance: number): string | null {
  if (balance <= 0) return 'Энэ нэхэмжлэх бүрэн төлөгдсөн байна.';
  if (!Number.isInteger(amount) || amount < 1 || amount > balance) {
    return `Төлбөрийн дүн 1₮-өөс ${formatTugrik(balance)} хүртэлх бүхэл тоо байна. Дүнгээ засна уу.`;
  }
  return null;
}

/** Refund at most paid minus already refunded. */
export function checkRefundAmount(amount: number, paid: number, refunded: number): string | null {
  const max = paid - refunded;
  if (max <= 0) return 'Буцаах төлбөр үлдээгүй байна.';
  if (!Number.isInteger(amount) || amount < 1 || amount > max) {
    return `Буцаалтын дүн 1₮-өөс ${formatTugrik(max)} хүртэлх бүхэл тоо байна. Дүнгээ засна уу.`;
  }
  return null;
}

/** Optional rule: with it on, a refund above the threshold waits for a second admin. */
export function needsSecondAdmin(
  amount: number,
  rule: { refundApprovalEnabled: boolean; refundApprovalThreshold: number },
): boolean {
  return rule.refundApprovalEnabled && amount > rule.refundApprovalThreshold;
}

const METHODS: Record<string, PaymentMethod> = {
  cash: 'cash',
  card: 'card',
  transfer: 'transfer',
  Бэлэн: 'cash',
  Карт: 'card',
  Данс: 'transfer',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Бэлэн',
  card: 'Карт',
  transfer: 'Данс',
  qpay: 'QPay',
};

export function parsePaymentMethod(value: unknown): PaymentMethod | null {
  return typeof value === 'string' ? (METHODS[value] ?? null) : null;
}
