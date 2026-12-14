import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { appointments, invoices, patients, payments, refunds, serviceBundles, services, visits } from '../../db/schema';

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

export async function listInvoicesWithPatient(db: Executor, patientId?: string) {
  return db
    .select({ invoice: invoices, patientName: patients.fullName })
    .from(invoices)
    .innerJoin(patients, eq(patients.id, invoices.patientId))
    .where(patientId ? eq(invoices.patientId, patientId) : undefined)
    .orderBy(desc(invoices.createdAt))
    .limit(300);
}

/** Patient name and the service of the visit, for the invoice detail. */
export async function invoiceLabels(
  db: Executor,
  invoice: { patientId: string; visitId: string | null; bundleId: string | null },
) {
  const [p] = await db.select({ name: patients.fullName }).from(patients).where(eq(patients.id, invoice.patientId));
  const [s] = invoice.visitId
    ? await db
        .select({ name: services.name })
        .from(visits)
        .innerJoin(appointments, eq(appointments.id, visits.appointmentId))
        .innerJoin(services, eq(services.id, appointments.serviceId))
        .where(eq(visits.id, invoice.visitId))
    : invoice.bundleId
      ? await db
          .select({ name: serviceBundles.name })
          .from(serviceBundles)
          .where(eq(serviceBundles.id, invoice.bundleId))
      : [];
  return { patientName: p?.name ?? '', serviceName: s?.name ?? '' };
}
