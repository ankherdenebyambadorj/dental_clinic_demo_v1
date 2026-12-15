import PDFDocument from 'pdfkit';
import type { PrescriptionItem } from '../../db/schema';
import { formatClinicDateTime } from '../../lib/time';
import { PDF_FONT, PDF_FONT_BOLD } from '../patient-app/summary-pdf';

export interface PrescriptionPdfInput {
  clinicName: string;
  clinicAddress: string;
  clinicPhone: string;
  logo: Buffer | null;
  doctorName: string;
  patientName: string;
  patientBirthDate: string | null;
  createdAt: Date;
  items: PrescriptionItem[];
  note: string;
}

/** An A5 prescription: clinic logo and details, patient, medicines, and the doctor's name to sign. */
export function renderPrescriptionPdf(input: PrescriptionPdfInput): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A5', margin: 40, info: { Title: 'Жор' } });
  doc.registerFont('body', PDF_FONT);
  doc.registerFont('bold', PDF_FONT_BOLD);
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const top = doc.y;
  let textLeft = left;
  if (input.logo) {
    doc.image(input.logo, left, top, { fit: [70, 50] });
    textLeft = left + 80;
  }
  doc
    .font('bold')
    .fontSize(14)
    .fillColor('#0f172a')
    .text(input.clinicName, textLeft, top, { width: width - (textLeft - left) });
  doc.font('body').fontSize(9).fillColor('#475569');
  const contact = [input.clinicAddress, input.clinicPhone].filter(Boolean).join(' · ');
  if (contact) doc.text(contact, textLeft, doc.y, { width: width - (textLeft - left) });
  doc.y = Math.max(doc.y, top + 56);
  doc
    .moveTo(left, doc.y)
    .lineTo(left + width, doc.y)
    .strokeColor('#cbd5e1')
    .stroke();
  doc.moveDown(0.8);

  doc.x = left;
  doc.font('bold').fontSize(16).fillColor('#0f172a').text('ЖОР', { align: 'center' });
  doc.moveDown(0.5);
  doc.font('body').fontSize(10);
  doc.text(`Огноо: ${formatClinicDateTime(input.createdAt)}`);
  doc.text(`Үйлчлүүлэгч: ${input.patientName}`);
  if (input.patientBirthDate) doc.text(`Төрсөн огноо: ${input.patientBirthDate.replaceAll('-', '.')}`);
  doc.moveDown(0.8);

  input.items.forEach((item, i) => {
    doc
      .font('bold')
      .fontSize(11)
      .text(`${i + 1}. ${item.drug}`);
    doc.font('body').fontSize(10);
    if (item.dose) doc.text(`Тун: ${item.dose}`, { indent: 14 });
    if (item.instructions) doc.text(`Хэрэглэх заавар: ${item.instructions}`, { indent: 14 });
    doc.moveDown(0.4);
  });
  if (input.note) {
    doc.moveDown(0.4);
    doc.font('body').fontSize(10).fillColor('#334155').text(input.note);
  }

  doc.moveDown(2);
  doc.fillColor('#0f172a').font('body').fontSize(10);
  doc.text(`Эмч: ${input.doctorName}`);
  doc.moveDown(1.2);
  doc.text('Гарын үсэг: ______________________');
  doc.end();
  return done;
}
