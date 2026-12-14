import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { dateField, reasonField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import { parsePaymentMethod } from './money-rules';
import { dayTotals } from './day-totals.service';
import * as service from './payments.service';

const amountField = z.number({ message: 'Дүнгээ тоогоор оруулна уу.' });

const paymentSchema = z.object({
  amount: amountField,
  method: z.unknown().transform((v, ctx) => {
    const method = parsePaymentMethod(v);
    if (!method) {
      ctx.addIssue({ code: 'custom', message: 'Төлбөрийн хэлбэр Бэлэн, Карт эсвэл Данс байна. Нэгийг сонгоно уу.' });
      return z.NEVER;
    }
    return method;
  }),
});

const refundSchema = z.object({ amount: amountField, reason: reasonField });

export function paymentRoutes(deps: AppDeps): Router {
  const r = Router();

  r.get(
    '/invoices',
    requireStaff('invoices.view'),
    handle(async (req, res) => {
      const patientId = typeof req.query.patientId === 'string' ? parseInput(z.uuid(), req.query.patientId) : undefined;
      const filter = parseInput(z.enum(['unpaid', 'paid', 'all']).default('all'), req.query.status);
      res.json({ invoices: await service.listInvoicesDetailed(deps.db, filter, patientId) });
    }),
  );

  r.get(
    '/payments/day-totals',
    requireStaff('payments.create'),
    handle(async (req, res) => {
      res.json(await dayTotals(deps.db, parseInput(dateField, req.query.date)));
    }),
  );

  r.get(
    '/invoices/:id',
    requireStaff('invoices.view'),
    handle(async (req, res) => {
      res.json(await service.invoiceSummary(deps.db, paramId(req)));
    }),
  );

  r.post(
    '/invoices/:id/payments',
    requireStaff('payments.create'),
    handle(async (req, res) => {
      const input = parseInput(paymentSchema, req.body);
      res
        .status(201)
        .json(await service.recordPayment(deps.db, currentStaff(req), paramId(req), input, deps.clock.now()));
    }),
  );

  r.post(
    '/invoices/:id/refunds',
    requireStaff('refunds.create'),
    handle(async (req, res) => {
      const input = parseInput(refundSchema, req.body);
      const result = await service.recordRefund(deps.db, currentStaff(req), paramId(req), input, deps.clock.now());
      // 202: accepted as a request; the refund happens when a second admin approves.
      if (result.kind === 'request') return void res.status(202).json({ request: result.request });
      res.status(201).json({ refund: result.refund, balance: result.balance });
    }),
  );

  r.get(
    '/refund-requests',
    requireStaff('refunds.create'),
    handle(async (_req, res) => void res.json({ requests: await service.listRefundRequests(deps.db) })),
  );

  r.post(
    '/refund-requests/:id/approve',
    requireStaff('refunds.create'),
    handle(async (req, res) => {
      res.json(await service.approveRefundRequest(deps.db, currentStaff(req), paramId(req), deps.clock.now()));
    }),
  );

  r.post(
    '/refund-requests/:id/reject',
    requireStaff('refunds.create'),
    handle(async (req, res) => {
      const { note } = parseInput(z.object({ note: reasonField }), req.body);
      const row = await service.rejectRefundRequest(deps.db, currentStaff(req), paramId(req), note, deps.clock.now());
      res.json({ request: row });
    }),
  );
  return r;
}
