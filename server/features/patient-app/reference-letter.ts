import { and, eq } from 'drizzle-orm';
import PDFDocument from 'pdfkit';
import type { Executor } from '../../db/client';
import { appointments, patients, services, staff, visits } from '../../db/schema';
import { notFound } from '../../lib/errors';
import { formatClinicDateTime } from '../../lib/time';
import { PDF_FONT, PDF_FONT_BOLD } from './summary-pdf';

export type LetterPurpose = 'insurance' | 'employer';

const PURPOSE_TEXT: Record<LetterPurpose, string> = {
  insurance: 'Даатгалын байгууллагад өгөхөд зориулав.',
  employer: 'Ажил олгогчид өгөхөд зориулав.',
};

/**
 * Only what the clinic itself recorded and finished: the visit date, service and doctor of the
 * patient's own finished visit. Internal notes and advice are never printed.
 */
export async function letterData(db: Executor, patientId: string, visitId: string) {
  const [row] = await db
    .select({
      patientName: patients.fullName,
      birthDate: patients.birthDate,
      finishedAt: visits.finishedAt,
      serviceName: services.name,
      doctorName: staff.fullName,
    })
    .from(visits)
    .innerJoin(patients, eq(patients.id, visits.patientId))
    .innerJoin(appointments, eq(appointments.id, visits.appointmentId))
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .innerJoin(staff, eq(staff.id, visits.doctorId))
    .where(and(eq(visits.id, visitId), eq(visits.patientId, patientId), eq(visits.status, 'done')));
  if (!row?.finishedAt) throw notFound('Дууссан үзлэг олдсонгүй. "Эмчилгээ" хэсгээс үзлэгээ сонгоно уу.');
  return { ...row, finishedAt: row.finishedAt };
}

export interface LetterInput {
  clinic: { name: string; address: string; phone: string };
  purpose: LetterPurpose;
  generatedAt: Date;
  data: Awaited<ReturnType<typeof letterData>>;
}

/** "Тодорхойлолт" for insurance or an employer, on the clinic's letterhead from settings. */
export function renderReferenceLetterPdf(input: LetterInput): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 60, info: { Title: 'Тодорхойлолт' } });
  doc.registerFont('body', PDF_FONT);
  doc.registerFont('bold', PDF_FONT_BOLD);
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const { clinic, data } = input;
  doc.font('bold').fontSize(16).text(clinic.name);
  doc.font('body').fontSize(10).fillColor('#475569');
  if (clinic.address) doc.text(clinic.address);
  if (clinic.phone) doc.text(`Утас: ${clinic.phone}`);
  doc.moveDown(2).fillColor('#0f172a');
  doc.font('bold').fontSize(18).text('ТОДОРХОЙЛОЛТ', { align: 'center' });
  doc.moveDown(1.5).font('body').fontSize(12);
  const born = data.birthDate ? ` (төрсөн огноо ${data.birthDate.replaceAll('-', '.')})` : '';
  const day = formatClinicDateTime(data.finishedAt).slice(0, 10);
  doc.text(
    `Иргэн ${data.patientName}${born} нь ${day}-нд манай эмнэлэгт "${data.serviceName}" үйлчилгээ авсан болохыг тодорхойлов. Эмчилгээг ${data.doctorName} эмч хийсэн.`,
    { align: 'justify', lineGap: 4 },
  );
  doc.moveDown();
  doc.text(PURPOSE_TEXT[input.purpose]);
  doc.moveDown(3);
  doc.text(`Олгосон: ${formatClinicDateTime(input.generatedAt).slice(0, 10)}`);
  doc.text('Тамга, гарын үсэг: ____________________');
  doc.moveDown(2).fontSize(9).fillColor('#475569');
  doc.text(
    `Энэхүү тодорхойлолтыг эмнэлгийн бүртгэлээс үүсгэв.${clinic.phone ? ` Баталгаажуулах бол ${clinic.phone} утсаар холбогдоно уу.` : ''}`,
  );
  doc.end();
  return done;
}
