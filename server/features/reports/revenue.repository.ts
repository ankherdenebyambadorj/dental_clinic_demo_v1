import { and, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { appointments, payments, refunds } from '../../db/schema';

const int = (col: unknown) => sql<number>`coalesce(sum(${col}), 0)::int`;

/** Paid minus refunded in [start, end): the "Орлого" card. */
export async function revenueBetween(db: Db, start: Date, end: Date) {
  const [paid] = await db
    .select({ n: int(payments.amount) })
    .from(payments)
    .where(and(gte(payments.createdAt, start), lt(payments.createdAt, end), isNull(payments.voidedAt)));
  const [refunded] = await db
    .select({ n: int(refunds.amount) })
    .from(refunds)
    .where(and(gte(refunds.createdAt, start), lt(refunds.createdAt, end)));
  return { paid: paid.n, refunded: refunded.n, revenue: paid.n - refunded.n };
}

/** Finished visits (appointments marked done) that started in [start, end). */
export async function doneVisitsBetween(db: Db, start: Date, end: Date): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(appointments)
    .where(and(gte(appointments.startsAt, start), lt(appointments.startsAt, end), eq(appointments.status, 'done')));
  return row.n;
}

/**
 * Payments minus refunds in [start, end) by the doctor of the invoiced visit.
 * Invoices without a visit (bundles) have no doctor: id null.
 */
export async function revenueByDoctor(db: Db, start: Date, end: Date) {
  const result = await db.execute<{ id: string | null; name: string | null; revenue: number }>(sql`
    with money as (
      select p.invoice_id, p.amount from payments p
        where p.voided_at is null and p.created_at >= ${start} and p.created_at < ${end}
      union all
      select r.invoice_id, -r.amount from refunds r
        where r.created_at >= ${start} and r.created_at < ${end}
    )
    select s.id, s.full_name as name, coalesce(sum(m.amount), 0)::int as revenue
    from money m
    join invoices i on i.id = m.invoice_id
    left join visits v on v.id = i.visit_id
    left join staff s on s.id = v.doctor_id
    group by s.id, s.full_name
    order by revenue desc`);
  return result.rows;
}
