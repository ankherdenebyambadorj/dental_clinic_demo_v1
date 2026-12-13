import { Router } from 'express';
import { and, gte, isNull, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { appointments, invoices, payments, refunds } from '../../db/schema';
import { handle } from '../../lib/http';
import { dateField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { zonedToUtc } from '../../lib/time';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import { cancellationSummary } from './cancellations.service';
import { adminDashboard, badges } from './dashboard.service';

const rangeSchema = z.object({ from: dateField, to: dateField });
const monthSchema = z
  .string({ message: 'Сараа сонгоно уу.' })
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Сараа ОООО-СС хэлбэрээр сонгоно уу.' });

/** Admin only. Sums in whole tugriks for clinic-local dates [from, to]. */
export function reportRoutes(deps: AppDeps): Router {
  const r = Router();
  r.get(
    '/reports/summary',
    requireStaff('reports.view'),
    handle(async (req, res) => {
      const { from, to } = parseInput(rangeSchema, req.query);
      const start = zonedToUtc(from, 0);
      const end = zonedToUtc(to, 24 * 60);
      const sum = (col: typeof invoices.total | typeof payments.amount | typeof refunds.amount) =>
        sql<number>`coalesce(sum(${col}), 0)::int`;
      const [inv] = await deps.db
        .select({ n: sum(invoices.total) })
        .from(invoices)
        .where(and(gte(invoices.createdAt, start), lt(invoices.createdAt, end), isNull(invoices.voidedAt)));
      const [paid] = await deps.db
        .select({ n: sum(payments.amount) })
        .from(payments)
        .where(and(gte(payments.createdAt, start), lt(payments.createdAt, end), isNull(payments.voidedAt)));
      const [ref] = await deps.db
        .select({ n: sum(refunds.amount) })
        .from(refunds)
        .where(and(gte(refunds.createdAt, start), lt(refunds.createdAt, end)));
      const byStatus = await deps.db
        .select({ status: appointments.status, count: sql<number>`count(*)::int` })
        .from(appointments)
        .where(and(gte(appointments.startsAt, start), lt(appointments.startsAt, end)))
        .groupBy(appointments.status);
      res.json({ invoiced: inv.n, paid: paid.n, refunded: ref.n, appointmentsByStatus: byStatus });
    }),
  );
  r.get(
    '/reports/dashboard',
    requireStaff('reports.view'),
    handle(async (req, res) => {
      const period = parseInput(z.enum(['today', 'week', 'month']).default('today'), req.query.period);
      res.json(await adminDashboard(deps.db, deps.clock.now(), period));
    }),
  );

  r.get(
    '/reports/cancellations',
    requireStaff('reports.view'),
    handle(async (req, res) => {
      const month = parseInput(monthSchema, req.query.month);
      res.json(await cancellationSummary(deps.db, month));
    }),
  );

  r.get(
    '/badges',
    requireStaff(),
    handle(async (req, res) => {
      res.json(await badges(deps.db, deps.clock.now(), currentStaff(req)));
    }),
  );
  return r;
}
