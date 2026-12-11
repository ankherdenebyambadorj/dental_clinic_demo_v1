import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';
import { formatTugrik } from '../../lib/money';
import { formatClinicDateTime } from '../../lib/time';
import type { Treatment } from './treatment.service';

const require = createRequire(import.meta.url);
/** DejaVu Sans covers Cyrillic, including Ө and Ү. It is embedded (subset) in every PDF. */
export const PDF_FONT = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf');
export const PDF_FONT_BOLD = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf');

export interface SummaryInput {
  clinicName: string;
  patientName: string;
  generatedAt: Date;
  treatment: Treatment;
  balance: number;
}

const STEP_LABELS: Record<string, string> = { planned: 'Төлөвлөсөн', done: 'Хийгдсэн', cancelled: 'Цуцалсан' };
const PLAN_LABELS: Record<string, string> = { active: 'Явагдаж байна', done: 'Дууссан', cancelled: 'Цуцалсан' };
const dateOnly = (d: Date) => formatClinicDateTime(d).slice(0, 10);

/** The treatment summary the patient downloads from "Эмчилгээ". */
export function renderTreatmentSummaryPdf(input: SummaryInput): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: 'Эмчилгээний хураангуй' } });
  doc.registerFont('body', PDF_FONT);
  doc.registerFont('bold', PDF_FONT_BOLD);
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const { treatment: t } = input;
  doc.font('bold').fontSize(18).text(input.clinicName);
  doc
    .font('body')
    .fontSize(11)
    .fillColor('#475569')
    .text(`Бэлтгэсэн: ${formatClinicDateTime(input.generatedAt)}`);
  doc.moveDown();
  doc.fillColor('#0f172a').font('bold').fontSize(14).text('Эмчилгээний хураангуй');
  doc.font('body').fontSize(11).text(`Үйлчлүүлэгч: ${input.patientName}`);
  doc.text(`Явц: ${t.progress.done}/${t.progress.total} алхам хийгдсэн`);
  doc.text(`Төлөх үлдэгдэл: ${formatTugrik(input.balance)}`);

  section(doc, 'Эмчилгээний төлөвлөгөө');
  if (t.plans.length === 0) doc.text('Төлөвлөгөө алга.');
  for (const plan of t.plans) {
    doc.font('bold').text(`${plan.title} (${PLAN_LABELS[plan.status] ?? plan.status})`);
    doc.font('body');
    for (const s of plan.steps) {
      const tooth = s.tooth ? `, шүд ${s.tooth}` : '';
      doc.text(`  ${s.seq}. ${s.serviceName ?? 'Алхам'}${tooth}: ${STEP_LABELS[s.status] ?? s.status}`);
    }
    doc.moveDown(0.5);
  }

  section(doc, 'Түүх');
  if (t.history.length === 0) doc.text('Дууссан үзлэг алга.');
  for (const h of t.history) {
    doc.font('bold').text(`${dateOnly(new Date(h.date))}  ${h.serviceName}`);
    doc.font('body').text(`  Эмч: ${h.doctorName}`);
    for (const tooth of h.teeth)
      doc.text(`  Шүд ${tooth.tooth}${tooth.surface ? ` (${tooth.surface})` : ''}: ${tooth.condition}`);
  }
  doc.end();
  return done;
}

function section(doc: PDFKit.PDFDocument, title: string): void {
  doc.moveDown();
  doc.font('bold').fontSize(13).text(title);
  doc.font('body').fontSize(11);
}
