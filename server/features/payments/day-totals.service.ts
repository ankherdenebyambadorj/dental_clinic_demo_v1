import { and, gte, isNull, lt, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { payments, refunds, type PaymentMethod } from '../../db/schema';
import { zonedToUtc } from '../../lib/time';

/** End-of-day closing: money taken on one clinic day, by method, voided payments left out. */
export async function dayTotals(db: Db, date: string) {
  const start = zonedToUtc(date, 0);
  const end = zonedToUtc(date, 24 * 60);
  const rows = await db
    .select({ method: payments.method, sum: sql<number>`coalesce(sum(${payments.amount}), 0)::int`, n: sql<number>`count(*)::int` })
    .from(payments)
    .where(and(gte(payments.createdAt, start), lt(payments.createdAt, end), isNull(payments.voidedAt)))
    .groupBy(payments.method);
  const [refunded] = await db
    .select({ sum: sql<number>`coalesce(sum(${refunds.amount}), 0)::int` })
    .from(refunds)
    .where(and(gte(refunds.createdAt, start), lt(refunds.createdAt, end)));
  const by = (m: PaymentMethod) => rows.find((r) => r.method === m)?.sum ?? 0;
  const cash = by('cash');
  const card = by('card');
  const transfer = by('transfer');
  const qpay = by('qpay');
  return {
    date,
    cash,
    card,
    transfer,
    // Only once QPay has taken money, so the drawer view stays the same for clinics without it.
    ...(qpay ? { qpay } : {}),
    refunds: refunded.sum,
    net: cash + card + transfer + qpay - refunded.sum,
    count: rows.reduce((n, r) => n + r.n, 0),
  };
}
