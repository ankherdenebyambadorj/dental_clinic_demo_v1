import { asc, eq } from 'drizzle-orm';
import sharp from 'sharp';
import type { Db } from '../../db/client';
import { prescriptions, staff, type PrescriptionItem } from '../../db/schema';
import { writeAudit, type Actor } from '../../lib/audit';
import { conflict, notFound } from '../../lib/errors';
import { BRANDING_BUCKET, type FileStorage } from '../../storage/storage';
import { assertOwnAppointment } from '../appointments/appointments.service';
import type { StaffRow } from '../auth/auth.types';
import { findPatient } from '../patients/patients.repository';
import { getSettings } from '../settings/settings.repository';
import { findVisit } from '../visits/visits.repository';
import { renderPrescriptionPdf } from './prescription-pdf';

const actorOf = (s: StaffRow): Actor => ({ kind: 'staff', id: s.id });

async function ownVisit(db: Db, actor: StaffRow, visitId: string) {
  const visit = await findVisit(db, visitId);
  if (!visit) throw notFound('Үзлэг олдсонгүй. Хуудсаа шинэчилнэ үү.');
  assertOwnAppointment(actor, visit);
  return visit;
}

async function ownPrescription(db: Db, actor: StaffRow, id: string) {
  const [row] = await db.select().from(prescriptions).where(eq(prescriptions.id, id));
  if (!row) throw notFound('Жор олдсонгүй.');
  assertOwnAppointment(actor, row);
  return row;
}

export async function createPrescription(
  db: Db,
  actor: StaffRow,
  visitId: string,
  input: { items: PrescriptionItem[]; note: string },
  now: Date,
) {
  const visit = await ownVisit(db, actor, visitId);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(prescriptions)
      .values({
        visitId,
        patientId: visit.patientId,
        doctorId: visit.doctorId,
        items: input.items,
        note: input.note,
        createdAt: now,
      })
      .returning();
    await writeAudit(tx, actorOf(actor), 'prescription.create', 'prescription', row.id, {
      visitId,
      items: input.items.length,
    });
    return row;
  });
}

export async function listPrescriptions(db: Db, actor: StaffRow, visitId: string) {
  await ownVisit(db, actor, visitId);
  return db
    .select()
    .from(prescriptions)
    .where(eq(prescriptions.visitId, visitId))
    .orderBy(asc(prescriptions.createdAt));
}

export async function voidPrescription(db: Db, actor: StaffRow, id: string, reason: string, now: Date) {
  const rx = await ownPrescription(db, actor, id);
  if (rx.voidedAt) throw conflict('already_void', 'Энэ жор аль хэдийн хүчингүй болсон.');
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(prescriptions)
      .set({ voidedAt: now, voidReason: reason })
      .where(eq(prescriptions.id, id))
      .returning();
    await writeAudit(tx, actorOf(actor), 'prescription.void', 'prescription', id, { reason });
    return row;
  });
}

/** The clinic logo as PNG for the PDF, or null when there is none or it cannot be read. */
async function logoPng(storage: FileStorage, path: string): Promise<Buffer | null> {
  if (!path) return null;
  try {
    return await sharp(await storage.download(BRANDING_BUCKET, path))
      .resize(240, 120, { fit: 'inside' })
      .flatten({ background: '#ffffff' })
      .png()
      .toBuffer();
  } catch {
    console.warn('[prescription] logo could not be read; printing without it');
    return null;
  }
}

export async function prescriptionPdf(db: Db, storage: FileStorage, actor: StaffRow, id: string) {
  const rx = await ownPrescription(db, actor, id);
  if (rx.voidedAt) throw conflict('voided', 'Энэ жор хүчингүй болсон тул хэвлэхгүй. Шинэ жор бичнэ үү.');
  const [settings, patient, [doctor]] = await Promise.all([
    getSettings(db),
    findPatient(db, rx.patientId),
    db.select({ fullName: staff.fullName }).from(staff).where(eq(staff.id, rx.doctorId)),
  ]);
  if (!patient) throw notFound('Үйлчлүүлэгч олдсонгүй.');
  const pdf = await renderPrescriptionPdf({
    clinicName: settings.clinicName,
    clinicAddress: settings.clinicAddress,
    clinicPhone: settings.clinicPhone ?? '',
    logo: await logoPng(storage, settings.clinicLogo),
    doctorName: doctor?.fullName ?? '',
    patientName: patient.fullName,
    patientBirthDate: patient.birthDate,
    createdAt: rx.createdAt,
    items: rx.items,
    note: rx.note,
  });
  await writeAudit(db, actorOf(actor), 'prescription.download', 'prescription', id, {});
  return pdf;
}
