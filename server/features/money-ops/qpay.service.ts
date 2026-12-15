import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import QRCode from 'qrcode';
import type { Db } from '../../db/client';
import { qpayCharges } from '../../db/schema';
import { SYSTEM_ACTOR, writeAudit, type Actor } from '../../lib/audit';
import { AppError, badRequest, conflict, forbidden, notFound } from '../../lib/errors';
import type { QpayGateway } from '../../integrations/qpay';
import { invoiceBalance } from '../payments/money-rules';
import * as repo from '../payments/payments.repository';
import { getSettings } from '../settings/settings.repository';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

async function balanceOf(db: Db, invoiceId: string) {
  const invoice = await repo.findInvoice(db, invoiceId);
  if (!invoice || invoice.voidedAt) throw notFound('Нэхэмжлэх олдсонгүй.');
  const totals = await repo.invoiceTotals(db, invoiceId);
  return { invoice, balance: invoiceBalance({ total: invoice.total, ...totals }) };
}

function view(row: typeof qpayCharges.$inferSelect, qrDataUrl?: string) {
  return {
    id: row.id,
    invoiceId: row.invoiceId,
    amount: row.amount,
    status: row.status,
    createdAt: row.createdAt,
    qrDataUrl,
  };
}

/**
 * A QR for the invoice's current balance. `origin` is the current site (never a fixed host):
 * QPay calls back to <origin>/api/public/qpay/callback/<id>?t=<secret>.
 */
export async function createCharge(
  db: Db,
  gateway: QpayGateway | null | undefined,
  actor: Actor & { kind: 'staff' | 'patient' },
  invoiceId: string,
  origin: string,
  now: Date,
) {
  const settings = await getSettings(db);
  if (!settings.qpayEnabled) {
    throw conflict('qpay_off', 'QPay асаагүй байна. Админ Эмнэлэг → Гадны үйлчилгээ хэсэгт асаана.');
  }
  if (!gateway) {
    throw new AppError(
      503,
      'qpay_unavailable',
      'QPay-н түлхүүр тохируулаагүй байна. Админ QPAY_* орчны хувьсагчдыг нэмнэ үү.',
    );
  }
  const { balance } = await balanceOf(db, invoiceId);
  if (balance <= 0) throw badRequest('nothing_due', 'Энэ нэхэмжлэхэд төлөх үлдэгдэл алга.');
  const secret = randomBytes(24).toString('base64url');
  const id = randomUUID();
  const created = await gateway.createInvoice({
    amount: balance,
    reference: id,
    description: 'Эмнэлгийн төлбөр',
    callbackUrl: `${origin}/api/public/qpay/callback/${id}?t=${secret}`,
  });
  const row = await db.transaction(async (tx) => {
    // One QR at a time per invoice: the lock makes requests that arrive together take turns,
    // so each one cancels the QR made before it and exactly one stays pending.
    await repo.findInvoice(tx, invoiceId, { lock: true });
    // An older QR of the same invoice is no longer shown; a late payment on it goes to review.
    await tx
      .update(qpayCharges)
      .set({ status: 'cancelled' })
      .where(and(eq(qpayCharges.invoiceId, invoiceId), eq(qpayCharges.status, 'pending')));
    const [saved] = await tx
      .insert(qpayCharges)
      .values({
        id,
        invoiceId,
        amount: balance,
        qpayInvoiceId: created.qpayInvoiceId,
        qrText: created.qrText,
        callbackHash: hash(secret),
        createdByKind: actor.kind,
        createdAt: now,
      })
      .returning();
    await writeAudit(tx, actor, 'qpay_charge.create', 'qpay_charge', saved.id, { invoiceId, amount: balance });
    return saved;
  });
  return view(row, await QRCode.toDataURL(row.qrText, { margin: 1, width: 320 }));
}

export async function chargeStatus(db: Db, id: string, patientId?: string) {
  const [row] = await db.select().from(qpayCharges).where(eq(qpayCharges.id, id));
  if (!row) throw notFound('QPay нэхэмжлэх олдсонгүй.');
  const { invoice, balance } = await balanceOf(db, row.invoiceId);
  if (patientId && invoice.patientId !== patientId) throw notFound('QPay нэхэмжлэх олдсонгүй.');
  return { charge: view(row), balance };
}

export async function latestCharges(db: Db, invoiceId: string) {
  const rows = await db
    .select()
    .from(qpayCharges)
    .where(eq(qpayCharges.invoiceId, invoiceId))
    .orderBy(desc(qpayCharges.createdAt))
    .limit(5);
  return rows.map((r) => view(r));
}

/**
 * QPay's callback. The body is ignored: the secret in the URL must match and QPay itself must
 * say the invoice is paid. The row is locked, so a repeated callback never records twice.
 */
export async function handleCallback(
  db: Db,
  gateway: QpayGateway | null | undefined,
  id: string,
  secret: string,
  now: Date,
) {
  const [row] = await db.select().from(qpayCharges).where(eq(qpayCharges.id, id));
  const expected = Buffer.from(row?.callbackHash ?? '', 'hex');
  const given = Buffer.from(hash(secret), 'hex');
  if (!row || expected.length !== given.length || !timingSafeEqual(expected, given)) {
    throw forbidden('bad_callback', 'Буруу холбоос. QPay-н callback хаяг таарахгүй байна.');
  }
  if (row.status === 'paid' || row.status === 'review') return { status: row.status };
  if (!gateway) throw new AppError(503, 'qpay_unavailable', 'QPay тохируулаагүй байна.');
  const check = await gateway.checkPayment(row.qpayInvoiceId);
  if (!check.paid) return { status: row.status };

  return db.transaction(async (tx) => {
    const [locked] = await tx.select().from(qpayCharges).where(eq(qpayCharges.id, id)).for('update');
    if (locked.status === 'paid' || locked.status === 'review') return { status: locked.status };
    const invoice = await repo.findInvoice(tx, locked.invoiceId, { lock: true });
    const totals = await repo.invoiceTotals(tx, locked.invoiceId);
    const balance = invoice && !invoice.voidedAt ? invoiceBalance({ total: invoice.total, ...totals }) : 0;
    const amount = check.amount || locked.amount;
    if (amount > balance || locked.status === 'cancelled') {
      await tx.update(qpayCharges).set({ status: 'review', paidAt: now }).where(eq(qpayCharges.id, id));
      await writeAudit(tx, SYSTEM_ACTOR, 'qpay_charge.review', 'qpay_charge', id, { amount, balance });
      return { status: 'review' as const };
    }
    const payment = await repo.insertPayment(tx, {
      invoiceId: locked.invoiceId,
      amount,
      method: 'qpay',
      receivedBy: null,
      createdAt: now,
    });
    await tx
      .update(qpayCharges)
      .set({ status: 'paid', paidAt: now, paymentId: payment.id })
      .where(eq(qpayCharges.id, id));
    await writeAudit(tx, SYSTEM_ACTOR, 'payment.create', 'payment', payment.id, {
      invoiceId: locked.invoiceId,
      amount,
      method: 'qpay',
    });
    return { status: 'paid' as const };
  });
}
