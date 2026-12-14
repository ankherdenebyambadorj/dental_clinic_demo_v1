import { and, desc, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import PDFDocument from 'pdfkit';
import type { Db } from '../../db/client';
import { invoices, monthlyReports, payments } from '../../db/schema';
import { formatTugrik } from '../../lib/money';
import { buildXlsx } from '../../lib/xlsx';
import { PDF_FONT, PDF_FONT_BOLD } from '../patient-app/summary-pdf';
import { doneVisitsBetween, revenueBetween, revenueByDoctor } from '../reports/revenue.repository';
import { monthOf, monthRange, previousMonth } from './month';
import { computePay } from './pay.service';

export interface MonthReport {
  month: string;
  invoiced: number;
  paid: number;
  refunded: number;
  revenue: number;
  visits: number;
  byMethod: { method: string; amount: number }[];
  byDoctor: { name: string; revenue: number }[];
  pay: { name: string; revenue: number; commission: number; minutes: number; hourlyPay: number; total: number }[];
}

const METHOD: Record<string, string> = { cash: 'Бэлэн', card: 'Карт', transfer: 'Данс', qpay: 'QPay' };

/** Money and visits of one clinic-local month. */
export async function buildMonthReport(db: Db, month: string): Promise<MonthReport> {
  const { start, end } = monthRange(month);
  const [money, visits, doctors, pay, [inv], methods] = await Promise.all([
    revenueBetween(db, start, end),
    doneVisitsBetween(db, start, end),
    revenueByDoctor(db, start, end),
    computePay(db, month),
    db
      .select({ n: sql<number>`coalesce(sum(${invoices.total}), 0)::int` })
      .from(invoices)
      .where(and(gte(invoices.createdAt, start), lt(invoices.createdAt, end), isNull(invoices.voidedAt))),
    db
      .select({ method: payments.method, amount: sql<number>`coalesce(sum(${payments.amount}), 0)::int` })
      .from(payments)
      .where(and(gte(payments.createdAt, start), lt(payments.createdAt, end), isNull(payments.voidedAt)))
      .groupBy(payments.method),
  ]);
  return {
    month,
    invoiced: inv.n,
    ...money,
    visits,
    byMethod: methods.map((m) => ({ method: METHOD[m.method] ?? m.method, amount: m.amount })),
    byDoctor: doctors.map((d) => ({ name: d.name ?? 'Эмчгүй (багц)', revenue: d.revenue })),
    pay: pay.map((p) => ({
      name: p.name,
      revenue: p.revenue,
      commission: p.commission,
      minutes: p.minutes,
      hourlyPay: p.hourlyPay,
      total: p.total,
    })),
  };
}

const hours = (minutes: number) => Math.round((minutes / 60) * 10) / 10;

export function reportXlsx(r: MonthReport): Buffer {
  return buildXlsx([
    {
      name: 'Нэгтгэл',
      rows: [
        ['Үзүүлэлт', 'Дүн'],
        ['Сар', r.month],
        ['Нэхэмжилсэн (₮)', r.invoiced],
        ['Төлсөн (₮)', r.paid],
        ['Буцаасан (₮)', r.refunded],
        ['Цэвэр орлого (₮)', r.revenue],
        ['Дууссан үзлэг', r.visits],
        ...r.byMethod.map((m) => [`Төлбөр: ${m.method} (₮)`, m.amount]),
      ],
    },
    { name: 'Эмчээр', rows: [['Эмч', 'Орлого (₮)'], ...r.byDoctor.map((d) => [d.name, d.revenue])] },
    {
      name: 'Цалин',
      rows: [
        ['Эмч', 'Орлого (₮)', 'Шимтгэл (₮)', 'Цаг', 'Цагийн хөлс (₮)', 'Нийт (₮)'],
        ...r.pay.map((p) => [p.name, p.revenue, p.commission, hours(p.minutes), p.hourlyPay, p.total]),
      ],
    },
  ]);
}

export function reportPdf(r: MonthReport, clinicName: string): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Сарын тайлан ${r.month}` } });
  doc.registerFont('body', PDF_FONT);
  doc.registerFont('bold', PDF_FONT_BOLD);
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  const line = (label: string, value: string) => {
    doc.font('body').fontSize(11).text(label, { continued: true }).font('bold').text(`  ${value}`);
  };
  doc
    .font('bold')
    .fontSize(18)
    .text(clinicName || 'Эмнэлэг');
  doc
    .font('body')
    .fontSize(13)
    .text(`Сарын тайлан · ${r.month.replace('-', '.')}`);
  doc.moveDown();
  line('Нэхэмжилсэн:', formatTugrik(r.invoiced));
  line('Төлсөн:', formatTugrik(r.paid));
  line('Буцаасан:', formatTugrik(r.refunded));
  line('Цэвэр орлого:', formatTugrik(r.revenue));
  line('Дууссан үзлэг:', String(r.visits));
  for (const m of r.byMethod) line(`${m.method}:`, formatTugrik(m.amount));
  doc.moveDown().font('bold').fontSize(13).text('Эмчээр');
  if (r.byDoctor.length === 0) doc.font('body').fontSize(11).text('Орлого бүртгэгдээгүй.');
  for (const d of r.byDoctor) line(`${d.name}:`, formatTugrik(d.revenue));
  doc.moveDown().font('bold').fontSize(13).text('Эмчийн цалин');
  for (const p of r.pay) {
    line(
      `${p.name}:`,
      `${formatTugrik(p.total)} (шимтгэл ${formatTugrik(p.commission)}, ${hours(p.minutes)} цаг ${formatTugrik(p.hourlyPay)})`,
    );
  }
  doc.end();
  return done;
}

/** On or after the 1st: the previous month's report is saved once. Safe to call any number of times. */
export async function ensureMonthlyReport(db: Db, now: Date): Promise<void> {
  const month = previousMonth(monthOf(now));
  const [saved] = await db
    .select({ month: monthlyReports.month })
    .from(monthlyReports)
    .where(eq(monthlyReports.month, month));
  if (saved) return;
  const data = await buildMonthReport(db, month);
  await db
    .insert(monthlyReports)
    .values({ month, data: data as unknown as Record<string, unknown>, createdAt: now })
    .onConflictDoNothing();
}

export async function listMonthlyReports(db: Db) {
  return db
    .select({ month: monthlyReports.month, createdAt: monthlyReports.createdAt })
    .from(monthlyReports)
    .orderBy(desc(monthlyReports.month))
    .limit(36);
}
