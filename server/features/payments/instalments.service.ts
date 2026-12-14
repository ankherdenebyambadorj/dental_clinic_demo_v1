import { and, asc, eq, isNull } from 'drizzle-orm';
import type { Db, Executor } from '../../db/client';
import { instalmentPlans, instalments } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { zonedParts } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';
import { checkInstalments, nextInstalment, type Instalment } from './instalment-rules';
import { invoiceBalance } from './money-rules';
import * as repo from './payments.repository';

const NEW_PLAN_REASON = 'Шинэ хуваарь гаргасан';

async function activePlan(db: Executor, invoiceId: string) {
  const [plan] = await db
    .select()
    .from(instalmentPlans)
    .where(and(eq(instalmentPlans.invoiceId, invoiceId), isNull(instalmentPlans.voidedAt)));
  return plan ?? null;
}

/** The active schedule with the next part due, or null when the invoice has none. */
export async function invoiceInstalments(db: Executor, invoiceId: string, now: Date) {
  const plan = await activePlan(db, invoiceId);
  if (!plan) return null;
  const items = await db
    .select({ dueDate: instalments.dueDate, amount: instalments.amount })
    .from(instalments)
    .where(eq(instalments.planId, plan.id))
    .orderBy(asc(instalments.seq));
  const { paid, refunded } = await repo.invoiceTotals(db, invoiceId);
  const next = nextInstalment(items, Math.max(0, paid - refunded - plan.basePaid), zonedParts(now).date);
  return { items, next, createdAt: plan.createdAt };
}

async function voidActive(tx: Executor, actor: StaffRow, invoiceId: string, reason: string, now: Date) {
  const [row] = await tx
    .update(instalmentPlans)
    .set({ voidedAt: now, voidedBy: actor.id, voidReason: reason })
    .where(and(eq(instalmentPlans.invoiceId, invoiceId), isNull(instalmentPlans.voidedAt)))
    .returning();
  return row ?? null;
}

/** Splits what the invoice still owes. A new schedule replaces (voids) the old one. */
export async function setInstalments(db: Db, actor: StaffRow, invoiceId: string, items: Instalment[], now: Date) {
  return db.transaction(async (tx) => {
    const invoice = await repo.findInvoice(tx, invoiceId, { lock: true });
    if (!invoice) throw notFound('Нэхэмжлэх олдсонгүй.');
    if (invoice.voidedAt) throw conflict('invoice_void', 'Энэ нэхэмжлэх хүчингүй болсон байна.');
    const totals = await repo.invoiceTotals(tx, invoiceId);
    const refusal = checkInstalments(items, invoiceBalance({ total: invoice.total, ...totals }), zonedParts(now).date);
    if (refusal) throw badRequest('invalid_instalments', refusal);
    await voidActive(tx, actor, invoiceId, NEW_PLAN_REASON, now);
    const [plan] = await tx
      .insert(instalmentPlans)
      .values({ invoiceId, basePaid: totals.paid - totals.refunded, createdBy: actor.id, createdAt: now })
      .returning();
    await tx.insert(instalments).values(items.map((i, n) => ({ planId: plan.id, seq: n + 1, ...i })));
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'instalments.set', 'invoice', invoiceId, {
      parts: items.length,
    });
    return plan;
  });
}

/** Stops the schedule (for example, the patient pays at once). The record stays, voided. */
export async function voidInstalments(db: Db, actor: StaffRow, invoiceId: string, reason: string, now: Date) {
  return db.transaction(async (tx) => {
    const row = await voidActive(tx, actor, invoiceId, reason, now);
    if (!row) throw notFound('Энэ нэхэмжлэхэд идэвхтэй хуваарь алга.');
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'instalments.void', 'invoice', invoiceId, { reason });
    return row;
  });
}
