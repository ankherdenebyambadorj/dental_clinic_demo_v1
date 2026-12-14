import { date, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const tz = (name: string) => timestamp(name, { withTimezone: true });

export type PayRow = {
  staffId: string;
  name: string;
  revenue: number;
  commissionPercent: number;
  commission: number;
  minutes: number;
  hourlyRate: number;
  hourlyPay: number;
  total: number;
};

export const monthlyReports = pgTable('monthly_reports', {
  month: text('month').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const payRuns = pgTable('pay_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  month: text('month').notNull(),
  rows: jsonb('rows').$type<PayRow[]>().notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const cashClosings = pgTable('cash_closings', {
  id: uuid('id').primaryKey().defaultRandom(),
  day: date('day', { mode: 'string' }).notNull(),
  expected: integer('expected').notNull(),
  counted: integer('counted').notNull(),
  difference: integer('difference').notNull(),
  reason: text('reason').notNull().default(''),
  closedBy: uuid('closed_by').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export type QpayStatus = 'pending' | 'paid' | 'review' | 'cancelled';

export const qpayCharges = pgTable('qpay_charges', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').notNull(),
  amount: integer('amount').notNull(),
  qpayInvoiceId: text('qpay_invoice_id').notNull(),
  qrText: text('qr_text').notNull(),
  callbackHash: text('callback_hash').notNull(),
  status: text('status').$type<QpayStatus>().notNull().default('pending'),
  paymentId: uuid('payment_id'),
  createdByKind: text('created_by_kind').$type<'staff' | 'patient'>().notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
  paidAt: tz('paid_at'),
});
