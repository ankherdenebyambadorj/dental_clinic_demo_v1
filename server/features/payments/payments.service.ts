import { desc, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Db, Executor } from '../../db/client';
import { invoices, patients, refundRequests, staff, type PaymentMethod } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors';
import { getSettings } from '../settings/settings.repository';
import type { StaffRow } from '../auth/auth.types';
import { checkPaymentAmount, checkRefundAmount, invoiceBalance, needsSecondAdmin } from './money-rules';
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
    ...(await repo.invoiceLabels(db, invoice)),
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
  now: Date = new Date(),
) {
  return db.transaction(async (tx) => writePayment(tx, actor, await lockOpenInvoice(tx, invoiceId), input, now));
}

/** Writes one payment inside the caller's transaction; `invoice` must already be locked or just created. */
export async function writePayment(
  tx: Executor,
  actor: StaffRow,
  invoice: { id: string; total: number },
  input: { amount: number; method: PaymentMethod },
  now: Date,
) {
  const totals = await repo.invoiceTotals(tx, invoice.id);
  const balance = invoiceBalance({ total: invoice.total, ...totals });
  const refusal = checkPaymentAmount(input.amount, balance);
  if (refusal) throw badRequest('invalid_amount', refusal);
  const payment = await repo.insertPayment(tx, {
    invoiceId: invoice.id,
    ...input,
    receivedBy: actor.id,
    createdAt: now,
  });
  await writeAudit(tx, { kind: 'staff', id: actor.id }, 'payment.create', 'payment', payment.id, {
    invoiceId: invoice.id,
    amount: input.amount,
    method: input.method,
  });
  return { payment, balance: balance - input.amount };
}

/** Checks the amount against the locked invoice and writes the refund. */
async function writeRefund(
  tx: Executor,
  actorId: string,
  invoiceId: string,
  input: { amount: number; reason: string },
  now: Date,
) {
  const invoice = await lockOpenInvoice(tx, invoiceId);
  const totals = await repo.invoiceTotals(tx, invoiceId);
  const refusal = checkRefundAmount(input.amount, totals.paid, totals.refunded);
  if (refusal) throw badRequest('invalid_amount', refusal);
  const refund = await repo.insertRefund(tx, { invoiceId, ...input, refundedBy: actorId, createdAt: now });
  await writeAudit(tx, { kind: 'staff', id: actorId }, 'refund.create', 'refund', refund.id, {
    invoiceId,
    amount: input.amount,
  });
  const balance = invoiceBalance({ total: invoice.total, paid: totals.paid, refunded: totals.refunded + input.amount });
  return { refund, balance };
}

/**
 * Admin only, with a reason, at most paid minus already refunded. With the optional
 * two-admin rule on, an amount above the threshold becomes a request for another admin.
 */
export async function recordRefund(
  db: Db,
  actor: StaffRow,
  invoiceId: string,
  input: { amount: number; reason: string },
  now: Date = new Date(),
) {
  return db.transaction(async (tx) => {
    const settings = await getSettings(tx);
    if (!needsSecondAdmin(input.amount, settings)) {
      return { kind: 'refund' as const, ...(await writeRefund(tx, actor.id, invoiceId, input, now)) };
    }
    await lockOpenInvoice(tx, invoiceId);
    const totals = await repo.invoiceTotals(tx, invoiceId);
    const refusal = checkRefundAmount(input.amount, totals.paid, totals.refunded);
    if (refusal) throw badRequest('invalid_amount', refusal);
    const [request] = await tx
      .insert(refundRequests)
      .values({ invoiceId, ...input, requestedBy: actor.id, requestedAt: now })
      .returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'refund_request.create', 'refund_request', request.id, {
      invoiceId,
      amount: input.amount,
    });
    return { kind: 'request' as const, request };
  });
}

async function lockPendingRequest(tx: Executor, actor: StaffRow, id: string) {
  const [request] = await tx.select().from(refundRequests).where(eq(refundRequests.id, id)).for('update');
  if (!request) throw notFound('Буцаалтын хүсэлт олдсонгүй.');
  if (request.status !== 'pending') throw conflict('already_decided', 'Энэ хүсэлтийг аль хэдийн шийдсэн байна.');
  if (request.requestedBy === actor.id) {
    throw forbidden('same_admin', 'Өөрийн хүсэлтээ батлах боломжгүй. Өөр админаар батлуулна уу.');
  }
  return request;
}

/** A second admin approves: the refund is written now, with the amount checked again. */
export async function approveRefundRequest(db: Db, actor: StaffRow, id: string, now: Date = new Date()) {
  return db.transaction(async (tx) => {
    const request = await lockPendingRequest(tx, actor, id);
    const { refund, balance } = await writeRefund(tx, actor.id, request.invoiceId, request, now);
    const [row] = await tx
      .update(refundRequests)
      .set({ status: 'approved', decidedBy: actor.id, decidedAt: now, refundId: refund.id })
      .where(eq(refundRequests.id, id))
      .returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'refund_request.approve', 'refund_request', id, {
      refundId: refund.id,
      amount: request.amount,
    });
    return { request: row, refund, balance };
  });
}

export async function rejectRefundRequest(db: Db, actor: StaffRow, id: string, note: string, now: Date = new Date()) {
  return db.transaction(async (tx) => {
    await lockPendingRequest(tx, actor, id);
    const [row] = await tx
      .update(refundRequests)
      .set({ status: 'rejected', decidedBy: actor.id, decidedAt: now, decisionNote: note })
      .where(eq(refundRequests.id, id))
      .returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'refund_request.reject', 'refund_request', id);
    return row;
  });
}

/** Newest first, with the invoice's patient and who asked. */
export async function listRefundRequests(db: Executor) {
  const requester = alias(staff, 'requester');
  return db
    .select({
      id: refundRequests.id,
      invoiceId: refundRequests.invoiceId,
      amount: refundRequests.amount,
      reason: refundRequests.reason,
      status: refundRequests.status,
      requestedAt: refundRequests.requestedAt,
      requestedBy: refundRequests.requestedBy,
      requestedByName: requester.fullName,
      decidedAt: refundRequests.decidedAt,
      decisionNote: refundRequests.decisionNote,
      patientName: patients.fullName,
    })
    .from(refundRequests)
    .innerJoin(requester, eq(requester.id, refundRequests.requestedBy))
    .innerJoin(invoices, eq(invoices.id, refundRequests.invoiceId))
    .innerJoin(patients, eq(patients.id, invoices.patientId))
    .orderBy(desc(refundRequests.requestedAt))
    .limit(100);
}

export type InvoiceFilter = 'unpaid' | 'paid' | 'all';

/** Invoices with patient name, paid, refunded and balance. Voided ones only under "all". */
export async function listInvoicesDetailed(db: Executor, filter: InvoiceFilter, patientId?: string) {
  const rows = await repo.listInvoicesWithPatient(db, patientId);
  const detailed = await Promise.all(
    rows.map(async ({ invoice, patientName }) => {
      const totals = await repo.invoiceTotals(db, invoice.id);
      return { ...invoice, patientName, ...totals, balance: invoiceBalance({ total: invoice.total, ...totals }) };
    }),
  );
  if (filter === 'unpaid') return detailed.filter((i) => !i.voidedAt && i.balance > 0);
  if (filter === 'paid') return detailed.filter((i) => !i.voidedAt && i.balance === 0);
  return detailed;
}
