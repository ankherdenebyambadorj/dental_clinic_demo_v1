import { strToU8, zipSync, type Zippable } from 'fflate';
import type { Db } from '../../db/client';
import type { FileMimeType } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import type { FileStorage } from '../../storage/storage';
import { EXTENSIONS, PATIENT_FILES_BUCKET } from '../files/file-type';
import { listPatientFiles, logAccess } from '../files/files.repository';
import { toFileDto } from '../files/files.service';
import { findPatient } from '../patients/patients.repository';
import * as me from '../me/me.service';
import { myTreatment } from './treatment.service';

export interface Account {
  id: string;
  patientId: string;
}

/** Safe, unique names inside the ZIP. */
export function zipFileName(index: number, originalName: string, mime: FileMimeType): string {
  const base =
    originalName
      .replace(/\.[^.]*$/, '')
      .replace(/[^\p{L}\p{N}_-]+/gu, '_')
      .slice(0, 60) || 'file';
  return `files/${String(index + 1).padStart(2, '0')}_${base}.${EXTENSIONS[mime]}`;
}

/**
 * "Бүх мэдээллээ татах": the patient's own data as JSON plus every file shared with them.
 * Hidden files and other patients' data are never read. Every file read is logged.
 */
export async function exportPatientZip(db: Db, storage: FileStorage, account: Account, now: Date): Promise<Uint8Array> {
  const patient = await findPatient(db, account.patientId);
  const files = await listPatientFiles(db, account.patientId, { sharedOnly: true });
  const data = {
    exportedAt: now.toISOString(),
    patient: patient && {
      fullName: patient.fullName,
      phone: patient.phone,
      birthDate: patient.birthDate,
    },
    appointments: await me.myAppointments(db, account.patientId, now),
    treatment: await myTreatment(db, account.patientId),
    invoices: await me.myInvoices(db, account.patientId),
    files: files.map(toFileDto),
  };
  const zip: Zippable = { 'data.json': strToU8(JSON.stringify(data, null, 2)) };
  for (const [i, f] of files.entries()) {
    zip[zipFileName(i, f.originalName, f.mimeType)] = await storage.download(PATIENT_FILES_BUCKET, f.storagePath);
  }
  await db.transaction(async (tx) => {
    const actor = { kind: 'patient' as const, id: account.id };
    for (const f of files) {
      await logAccess(tx, { fileId: f.id, action: 'download', patientAccountId: account.id });
      await writeAudit(tx, actor, 'file.download', 'file', f.id, { via: 'export' });
    }
    await writeAudit(tx, actor, 'patient.export', 'patient', account.patientId, { files: files.length });
  });
  return zipSync(zip);
}
