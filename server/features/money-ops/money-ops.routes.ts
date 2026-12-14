import { Router, type Request } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { FakeQpayGateway } from '../../integrations/qpay';
import { writeAudit } from '../../lib/audit';
import { notFound } from '../../lib/errors';
import { handle, paramId } from '../../lib/http';
import { dateField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentLinkedPatient, currentStaff, requireLinkedPatient, requireStaff } from '../auth/auth.middleware';
import * as repo from '../payments/payments.repository';
import { getSettings } from '../settings/settings.repository';
import { cashClosing, closeCash } from './cash-closing.service';
import { computePay, createPayRun, setDoctorPay } from './pay.service';
import * as qpay from './qpay.service';
import { buildMonthReport, ensureMonthlyReport, listMonthlyReports, reportPdf, reportXlsx } from './report.service';
import { monthlyReports, payRuns, qpayCharges as qpayChargesTable } from '../../db/schema';
import { desc, eq } from 'drizzle-orm';
import type { MonthReport } from './report.service';

const month = z
  .string({ message: 'Сараа сонгоно уу.' })
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Сараа ОООО-СС хэлбэрээр сонгоно уу.' });
const format = z.enum(['xlsx', 'pdf'], { message: 'Файлын төрөл xlsx эсвэл pdf байна.' });
const paySchema = z.object({
  commissionPercent: z
    .number({ message: 'Шимтгэлийн хувийг тоогоор бичнэ үү.' })
    .int({ message: 'Шимтгэлийн хувь бүхэл тоо байна.' })
    .min(0, { message: 'Шимтгэлийн хувь 0-100 байна.' })
    .max(100, { message: 'Шимтгэлийн хувь 0-100 байна.' }),
  hourlyRate: z
    .number({ message: 'Цагийн хөлсийг тоогоор бичнэ үү.' })
    .int({ message: 'Цагийн хөлс бүхэл төгрөг байна.' })
    .min(0, { message: 'Цагийн хөлс 0-1,000,000₮ байна.' })
    .max(1_000_000, { message: 'Цагийн хөлс 0-1,000,000₮ байна.' }),
});
const closingSchema = z.object({
  date: dateField,
  counted: z
    .number({ message: 'Тоолсон бэлэн мөнгөө бичнэ үү.' })
    .int({ message: 'Бүхэл төгрөгөөр бичнэ үү.' })
    .min(0, { message: 'Тоолсон дүн 0-ээс бага байж болохгүй.' })
    .max(1_000_000_000, { message: 'Дүн хэт их байна.' }),
  reason: z.string().trim().max(300, { message: 'Шалтгаан 300 тэмдэгтээс хэтрэхгүй.' }).default(''),
});

/** The site the request came to, so QPay calls back to this clinic's own domain. */
const originOf = (req: Request) => `${req.protocol}://${req.get('host') ?? 'localhost'}`;

const TYPES = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pdf: 'application/pdf' };

/** Step 3B: exports, the monthly report, doctor pay, cash closing and QPay. */
export function moneyOpsRoutes(deps: AppDeps): Router {
  const r = Router();
  const now = () => deps.clock.now();
  const admin = requireStaff('reports.view');

  async function sendReport(res: import('express').Response, report: MonthReport, kind: 'xlsx' | 'pdf') {
    const settings = await getSettings(deps.db);
    const file = kind === 'xlsx' ? reportXlsx(report) : await reportPdf(report, settings.clinicName);
    res.set('Content-Type', TYPES[kind]);
    res.set('Content-Disposition', `attachment; filename="report-${report.month}.${kind}"`);
    res.send(file);
  }

  r.get(
    '/reports/export',
    admin,
    handle(async (req, res) => {
      const q = parseInput(z.object({ month, format }), req.query);
      const actor = currentStaff(req);
      const report = await buildMonthReport(deps.db, q.month);
      await writeAudit(deps.db, { kind: 'staff', id: actor.id }, 'report.export', 'report', null, q);
      await sendReport(res, report, q.format);
    }),
  );
  r.get(
    '/reports/monthly',
    admin,
    handle(async (_req, res) => {
      await ensureMonthlyReport(deps.db, now());
      res.json({ reports: await listMonthlyReports(deps.db) });
    }),
  );
  r.get(
    '/reports/monthly/:month',
    admin,
    handle(async (req, res) => {
      const m = parseInput(month, req.params.month);
      const { format: kind } = parseInput(z.object({ format }), req.query);
      const [row] = await deps.db.select().from(monthlyReports).where(eq(monthlyReports.month, m));
      if (!row) throw notFound('Энэ сарын тайлан бэлдэгдээгүй байна.');
      const actor = currentStaff(req);
      await writeAudit(deps.db, { kind: 'staff', id: actor.id }, 'report.export', 'report', null, {
        month: m,
        format: kind,
        monthly: true,
      });
      await sendReport(res, row.data as unknown as MonthReport, kind);
    }),
  );

  /** Which external services have keys: the admin switch card explains a missing key. */
  r.get(
    '/admin/integrations',
    requireStaff('settings.manage'),
    handle(async (_req, res) => {
      res.json({
        qpay: deps.qpay ? deps.qpay.kind : 'missing',
        sms: deps.sms ? deps.sms.kind : 'missing',
        push: deps.push ? deps.push.kind : 'missing',
      });
    }),
  );

  // Doctor pay
  r.patch(
    '/staff/:id/pay',
    requireStaff('pay.manage'),
    handle(async (req, res) => {
      const input = parseInput(paySchema, req.body);
      res.json({ pay: await setDoctorPay(deps.db, currentStaff(req), paramId(req), input) });
    }),
  );
  r.get(
    '/reports/doctor-pay',
    requireStaff('pay.manage'),
    handle(async (req, res) => {
      const q = parseInput(z.object({ month }), req.query);
      const [last] = await deps.db
        .select()
        .from(payRuns)
        .where(eq(payRuns.month, q.month))
        .orderBy(desc(payRuns.createdAt))
        .limit(1);
      res.json({ month: q.month, rows: await computePay(deps.db, q.month), lastRun: last ?? null });
    }),
  );
  r.post(
    '/reports/doctor-pay',
    requireStaff('pay.manage'),
    handle(async (req, res) => {
      const q = parseInput(z.object({ month }), req.body);
      res.status(201).json({ run: await createPayRun(deps.db, now(), currentStaff(req), q.month) });
    }),
  );

  // Daily cash closing
  r.get(
    '/cash-closings',
    requireStaff('payments.create'),
    handle(async (req, res) => {
      const { date } = parseInput(z.object({ date: dateField }), req.query);
      res.json(await cashClosing(deps.db, date));
    }),
  );
  r.post(
    '/cash-closings',
    requireStaff('payments.create'),
    handle(async (req, res) => {
      const input = parseInput(closingSchema, req.body);
      res.status(201).json({ closing: await closeCash(deps.db, now(), currentStaff(req), input) });
    }),
  );

  // QPay
  r.post(
    '/invoices/:id/qpay',
    requireStaff('payments.create'),
    handle(async (req, res) => {
      const actor = { kind: 'staff' as const, id: currentStaff(req).id };
      const charge = await qpay.createCharge(deps.db, deps.qpay, actor, paramId(req), originOf(req), now());
      res.status(201).json({ charge });
    }),
  );
  r.get(
    '/qpay-charges/:id',
    requireStaff('payments.create'),
    handle(async (req, res) => void res.json(await qpay.chargeStatus(deps.db, paramId(req)))),
  );
  r.post(
    '/me/invoices/:id/qpay',
    requireLinkedPatient,
    handle(async (req, res) => {
      const me = currentLinkedPatient(req);
      const invoice = await repo.findInvoice(deps.db, paramId(req));
      if (!invoice || invoice.patientId !== me.patientId) throw notFound('Нэхэмжлэх олдсонгүй.');
      const actor = { kind: 'patient' as const, id: me.id };
      const charge = await qpay.createCharge(deps.db, deps.qpay, actor, invoice.id, originOf(req), now());
      res.status(201).json({ charge });
    }),
  );
  r.get(
    '/me/qpay-charges/:id',
    requireLinkedPatient,
    handle(async (req, res) => {
      res.json(await qpay.chargeStatus(deps.db, paramId(req), currentLinkedPatient(req).patientId));
    }),
  );
  r.post(
    '/public/qpay/callback/:id',
    handle(async (req, res) => {
      const secret = typeof req.query.t === 'string' ? req.query.t : '';
      res.json(await qpay.handleCallback(deps.db, deps.qpay, paramId(req), secret, now()));
    }),
  );

  // Development only: plays the customer's bank app against the fake QPay.
  if (deps.qpay instanceof FakeQpayGateway && process.env.NODE_ENV !== 'production') {
    const fake = deps.qpay;
    r.post(
      '/dev/qpay/:id/pay',
      handle(async (req, res) => {
        const [row] = await deps.db
          .select()
          .from(qpayChargesTable)
          .where(eq(qpayChargesTable.id, paramId(req)));
        if (!row) throw notFound('QPay нэхэмжлэх олдсонгүй.');
        const url = fake.markPaid(row.qpayInvoiceId);
        const secret = url ? (new URL(url).searchParams.get('t') ?? '') : '';
        res.json(await qpay.handleCallback(deps.db, fake, row.id, secret, now()));
      }),
    );
  }
  return r;
}
