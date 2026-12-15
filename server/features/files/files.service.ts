import { randomUUID } from 'node:crypto';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { files, visits, type PhotoKind } from '../../db/schema';
import { writeAudit, type Actor } from '../../lib/audit';
import { badRequest, notFound } from '../../lib/errors';
import type { FileStorage } from '../../storage/storage';
import type { StaffRow } from '../auth/auth.types';
import { getSettings } from '../settings/settings.repository';
import { assertCanSeePatient } from '../patients/patients.access';
import { detectFileType, EXTENSIONS, MAX_FILE_BYTES, PATIENT_FILES_BUCKET, SIGNED_URL_SECONDS } from './file-type';
import * as repo from './files.repository';

export type AccessMode = 'view' | 'download';

/** Public shape: never exposes the storage path. */
export function toFileDto(f: repo.FileRow) {
  return {
    id: f.id,
    patientId: f.patientId,
    visitId: f.visitId,
    mimeType: f.mimeType,
    sizeBytes: f.sizeBytes,
    originalName: f.originalName,
    sharedWithPatient: f.sharedWithPatient,
    photoKind: f.photoKind,
    createdAt: f.createdAt,
  };
}

export async function upload(
  db: Db,
  storage: FileStorage,
  actor: StaffRow,
  patientId: string,
  file: { buffer: Buffer; originalname: string; size: number },
  visitId: string | null = null,
) {
  await assertCanSeePatient(db, actor, patientId);
  if (visitId) {
    const [visit] = await db.select({ patientId: visits.patientId }).from(visits).where(eq(visits.id, visitId));
    if (!visit || visit.patientId !== patientId) {
      throw badRequest('invalid_visit', 'Үзлэг олдсонгүй эсвэл өөр өвчтөнийх байна. Үзлэгээ дахин сонгоно уу.');
    }
  }
  if (file.size > MAX_FILE_BYTES) throw badRequest('file_too_large', 'Файл 20MB-аас ихгүй байна.');
  const { dicomEnabled } = await getSettings(db);
  const mimeType = detectFileType(file.buffer, { dicom: dicomEnabled });
  if (!mimeType) {
    throw badRequest(
      'file_type',
      dicomEnabled ? 'Зөвхөн JPG, PNG, PDF эсвэл DICOM файл оруулна уу.' : 'Зөвхөн JPG, PNG эсвэл PDF файл оруулна уу.',
    );
  }

  const storagePath = `patients/${patientId}/${randomUUID()}.${EXTENSIONS[mimeType]}`;
  await storage.upload(PATIENT_FILES_BUCKET, storagePath, file.buffer, mimeType);
  return db.transaction(async (tx) => {
    const row = await repo.insertFile(tx, {
      patientId,
      visitId,
      storagePath,
      mimeType,
      sizeBytes: file.size,
      originalName: file.originalname.slice(0, 200),
      uploadedBy: actor.id,
    });
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'file.upload', 'file', row.id, {
      patientId,
      mimeType,
      sizeBytes: file.size,
    });
    return row;
  });
}

export async function listForStaff(db: Db, actor: StaffRow, patientId: string) {
  await assertCanSeePatient(db, actor, patientId);
  return repo.listPatientFiles(db, patientId, { sharedOnly: false });
}

async function mustFindForStaff(db: Db, actor: StaffRow, id: string) {
  const file = await repo.findFile(db, id);
  if (!file) throw notFound('Файл олдсонгүй.');
  await assertCanSeePatient(db, actor, file.patientId);
  return file;
}

/** Only a doctor (own patient) or admin may change sharing. */
export async function share(db: Db, actor: StaffRow, id: string, shared: boolean) {
  const file = await mustFindForStaff(db, actor, id);
  return db.transaction(async (tx) => {
    const row = await repo.setShared(tx, file.id, shared);
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'file.share', 'file', file.id, { shared });
    return row;
  });
}

/** Marks an image as taken "before" or "after" treatment (null clears it), for the side-by-side view. */
export async function setPhotoKind(db: Db, actor: StaffRow, id: string, kind: PhotoKind | null) {
  const file = await mustFindForStaff(db, actor, id);
  if (kind && !file.mimeType.startsWith('image/')) {
    throw badRequest('not_a_photo', 'Зөвхөн зургийг "өмнө", "дараа" гэж тэмдэглэнэ.');
  }
  return db.transaction(async (tx) => {
    const [row] = await tx.update(files).set({ photoKind: kind }).where(eq(files.id, file.id)).returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'file.photo_kind', 'file', file.id, { kind });
    return row;
  });
}

async function signedLink(
  db: Db,
  storage: FileStorage,
  file: repo.FileRow,
  mode: AccessMode,
  who: { staffId?: string; patientAccountId?: string },
  actor: Actor,
) {
  const url = await storage.signedUrl(
    PATIENT_FILES_BUCKET,
    file.storagePath,
    SIGNED_URL_SECONDS,
    mode === 'download' ? file.originalName || `file.${EXTENSIONS[file.mimeType]}` : undefined,
  );
  await db.transaction(async (tx) => {
    await repo.logAccess(tx, { fileId: file.id, action: mode, ...who });
    await writeAudit(tx, actor, `file.${mode}`, 'file', file.id);
  });
  return { url, expiresIn: SIGNED_URL_SECONDS };
}

export async function linkForStaff(db: Db, storage: FileStorage, actor: StaffRow, id: string, mode: AccessMode) {
  const file = await mustFindForStaff(db, actor, id);
  return signedLink(db, storage, file, mode, { staffId: actor.id }, { kind: 'staff', id: actor.id });
}

/** A patient only reaches files that are their own and shared with them. */
export async function linkForPatient(
  db: Db,
  storage: FileStorage,
  account: { id: string; patientId: string },
  id: string,
  mode: AccessMode,
) {
  const file = await repo.findFile(db, id);
  if (!file || file.patientId !== account.patientId || !file.sharedWithPatient) throw notFound('Файл олдсонгүй.');
  return signedLink(db, storage, file, mode, { patientAccountId: account.id }, { kind: 'patient', id: account.id });
}

/** "Бүгдийг нээх": a view link for every file of one visit; each opening is logged as usual. */
export async function openVisitFiles(db: Db, storage: FileStorage, actor: StaffRow, visitId: string) {
  const [visit] = await db.select().from(visits).where(eq(visits.id, visitId));
  if (!visit) throw notFound('Үзлэг олдсонгүй.');
  await assertCanSeePatient(db, actor, visit.patientId);
  const rows = await db
    .select()
    .from(files)
    .where(and(eq(files.visitId, visitId), isNull(files.voidedAt)))
    .orderBy(asc(files.createdAt));
  const who = { staffId: actor.id };
  const actorRef: Actor = { kind: 'staff', id: actor.id };
  const opened = [];
  for (const row of rows) {
    opened.push({ ...toFileDto(row), ...(await signedLink(db, storage, row, 'view', who, actorRef)) });
  }
  return opened;
}
