import type { Db, Executor } from '../../db/client';
import type { PaymentMethod } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { badRequest, conflict, notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';
import { checkPaymentAmount, checkRefundAmount, invoiceBalance } from './money-rules';
import * as repo from './payments.repository';

async function lockOpenInvoice(tx: Executor, id: string) {
  const invoice = await repo.findInvoice(tx, id, { lock: true });
  if (!invoice) throw notFound('Нэхэмжлэх олдсонгүй.');
  if (invoice.voidedAt) throw conflict('invoice_void', 'Энэ нэхэмжлэх хүчингүй болсон байна.');
  return invoice;
}

export async function invoiceSummary(db: Executor, id: string) {
  const invoice = await repo.findInvoice(db, id);
  if (!invoice) throw notFound('Нэхэмжлэх олдсонгүй.');
  const totals = await repo.invoiceTotals(db, id);
  return {
    invoice,
    ...totals,
    balance: invoiceBalance({ total: invoice.total, ...totals }),
    payments: await repo.listPayments(db, id),
    refunds: await repo.listRefunds(db, id),
  };
}

/** Rule 3: whole tugriks from 1 to the balance. The invoice row is locked meanwhile. */
export async function recordPayment(
  db: Db,
  actor: StaffRow,
  invoiceId: string,
  input: { amount: number; method: PaymentMethod },
) {
  return db.transaction(async (tx) => {
    const invoice = await lockOpenInvoice(tx, invoiceId);
    const totals = await repo.invoiceTotals(tx, invoiceId);
    const balance = invoiceBalance({ total: invoice.total, ...totals });
    const refusal = checkPaymentAmount(input.amount, balance);
    if (refusal) throw badRequest('invalid_amount', refusal);
    const payment = await repo.insertPayment(tx, { invoiceId, ...input, receivedBy: actor.id });
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'payment.create', 'payment', payment.id, {
      invoiceId,
      amount: input.amount,
      method: input.method,
    });
    return { payment, balance: balance - input.amount };
  });
}

/** Admin only, with a reason, at most paid minus already refunded. */
export async function recordRefund(
  db: Db,
  actor: StaffRow,
  invoiceId: string,
  input: { amount: number; reason: string },
) {
  return db.transaction(async (tx) => {
    const invoice = await lockOpenInvoice(tx, invoiceId);
    const totals = await repo.invoiceTotals(tx, invoiceId);
    const refusal = checkRefundAmount(input.amount, totals.paid, totals.refunded);
    if (refusal) throw badRequest('invalid_amount', refusal);
    const refund = await repo.insertRefund(tx, { invoiceId, ...input, refundedBy: actor.id });
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'refund.create', 'refund', refund.id, {
      invoiceId,
      amount: input.amount,
    });
    const balance = invoiceBalance({
      total: invoice.total,
      paid: totals.paid,
      refunded: totals.refunded + input.amount,
    });
    return { refund, balance };
  });
}
