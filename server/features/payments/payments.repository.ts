import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { invoices, payments, refunds } from '../../db/schema';

export async function findInvoice(db: Executor, id: string, opts: { lock?: boolean } = {}) {
  const q = db.select().from(invoices).where(eq(invoices.id, id));
  const [row] = opts.lock ? await q.for('update') : await q;
  return row ?? null;
}

export async function invoiceTotals(db: Executor, invoiceId: string) {
  const [p] = await db
    .select({ n: sql<number>`coalesce(sum(${payments.amount}), 0)::int` })
    .from(payments)
    .where(and(eq(payments.invoiceId, invoiceId), isNull(payments.voidedAt)));
  const [r] = await db
    .select({ n: sql<number>`coalesce(sum(${refunds.amount}), 0)::int` })
    .from(refunds)
    .where(eq(refunds.invoiceId, invoiceId));
  return { paid: p.n, refunded: r.n };
}

export async function listInvoices(db: Executor, patientId?: string) {
  return db
    .select()
    .from(invoices)
    .where(patientId ? eq(invoices.patientId, patientId) : undefined)
    .orderBy(desc(invoices.createdAt))
    .limit(200);
}

export async function listPayments(db: Executor, invoiceId: string) {
  return db.select().from(payments).where(eq(payments.invoiceId, invoiceId)).orderBy(payments.createdAt);
}

export async function listRefunds(db: Executor, invoiceId: string) {
  return db.select().from(refunds).where(eq(refunds.invoiceId, invoiceId)).orderBy(refunds.createdAt);
}

export async function insertPayment(db: Executor, values: typeof payments.$inferInsert) {
  const [row] = await db.insert(payments).values(values).returning();
  return row;
}

export async function insertRefund(db: Executor, values: typeof refunds.$inferInsert) {
  const [row] = await db.insert(refunds).values(values).returning();
  return row;
}
