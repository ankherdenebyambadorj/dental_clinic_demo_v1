import PDFDocument from 'pdfkit';
import { formatTugrik } from '../../lib/money';
import { formatClinicDateTime } from '../../lib/time';
import { PDF_FONT, PDF_FONT_BOLD } from '../patient-app/summary-pdf';

export interface PlanPdfInput {
  clinicName: string;
  clinicPhone: string | null;
  patientName: string;
  doctorName: string;
  title: string;
  generatedAt: Date;
  steps: {
    seq: number;
    serviceName: string | null;
    tooth: number | null;
    note: string;
    price: number;
    status: string;
  }[];
}

const STATUS: Record<string, string> = { planned: 'Хийгдэнэ', done: 'Хийгдсэн', cancelled: 'Цуцалсан' };

/** The plan the doctor hands to the patient: each stage with its approximate price. */
export function renderPlanPdf(input: PlanPdfInput): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: 'Эмчилгээний төлөвлөгөө' } });
  doc.registerFont('body', PDF_FONT);
  doc.registerFont('bold', PDF_FONT_BOLD);
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  doc.font('bold').fontSize(18).text(input.clinicName);
  doc.font('body').fontSize(10).fillColor('#475569');
  if (input.clinicPhone) doc.text(`Утас: ${input.clinicPhone}`);
  doc.text(`Бэлтгэсэн: ${formatClinicDateTime(input.generatedAt)}`);
  doc.moveDown();
  doc.fillColor('#0f172a').font('bold').fontSize(15).text('Эмчилгээний төлөвлөгөө');
  doc.font('body').fontSize(11);
  doc.text(`Үйлчлүүлэгч: ${input.patientName}`);
  doc.text(`Эмч: ${input.doctorName}`);
  doc.text(`Төлөвлөгөө: ${input.title}`);
  doc.moveDown();

  const active = input.steps.filter((s) => s.status !== 'cancelled');
  if (active.length === 0) doc.text('Үе шат нэмэгдээгүй байна.');
  for (const s of active) {
    const tooth = s.tooth ? ` · шүд ${s.tooth}` : '';
    doc.font('bold').text(`${s.seq}. ${s.serviceName ?? 'Үе шат'}${tooth}`, { continued: true });
    doc.font('body').text(`   ${formatTugrik(s.price)} (ойролцоогоор) · ${STATUS[s.status] ?? s.status}`);
    if (s.note) doc.fillColor('#475569').text(`   ${s.note}`).fillColor('#0f172a');
    doc.moveDown(0.3);
  }
  const remaining = active.filter((s) => s.status === 'planned').reduce((sum, s) => sum + s.price, 0);
  const total = active.reduce((sum, s) => sum + s.price, 0);
  doc.moveDown();
  doc.font('bold').text(`Нийт ойролцоо үнэ: ${formatTugrik(total)}`);
  doc.font('body').text(`Үлдсэн үе шатууд: ${formatTugrik(remaining)}`);
  doc.moveDown();
  doc
    .fontSize(9)
    .fillColor('#475569')
    .text('Үнэ ойролцоо бөгөөд эмчилгээний явцад өөрчлөгдөж болно. Эцсийн дүнг үзлэг бүрийн нэхэмжлэхээр төлнө.');
  doc.end();
  return done;
}
