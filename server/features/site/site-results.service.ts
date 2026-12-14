import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { Db, Executor } from '../../db/client';
import { files, patientPhotoConsents, siteResults } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { BRANDING_BUCKET, type FileStorage } from '../../storage/storage';
import type { StaffRow } from '../auth/auth.types';
import { PATIENT_FILES_BUCKET } from '../files/file-type';
import { resizeToWebp } from './site-images.service';

const RESULT_WIDTH = 1200;

export async function activeConsent(db: Executor, patientId: string) {
  const [row] = await db
    .select()
    .from(patientPhotoConsents)
    .where(and(eq(patientPhotoConsents.patientId, patientId), isNull(patientPhotoConsents.withdrawnAt)));
  return row ?? null;
}

export async function giveConsent(db: Db, actor: StaffRow, patientId: string) {
  return db.transaction(async (tx) => {
    if (await activeConsent(tx, patientId)) {
      throw conflict('consent_exists', 'Зөвшөөрөл аль хэдийн бүртгэгдсэн байна.');
    }
    const [row] = await tx.insert(patientPhotoConsents).values({ patientId, recordedBy: actor.id }).returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'photo_consent.give', 'patient', patientId, {});
    return row;
  });
}

/** Hides every published result of the patient at once (the public list checks the consent). */
export async function withdrawConsent(db: Db, actor: StaffRow, patientId: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(patientPhotoConsents)
      .set({ withdrawnAt: new Date(), withdrawnBy: actor.id })
      .where(and(eq(patientPhotoConsents.patientId, patientId), isNull(patientPhotoConsents.withdrawnAt)))
      .returning();
    if (!row) throw notFound('Бүртгэлтэй зөвшөөрөл алга.');
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'photo_consent.withdraw', 'patient', patientId, {});
    return row;
  });
}

const BAD_PAIR = 'Нэг өвчтөний "өмнө" ба "дараа" гэж тэмдэглэсэн зургийг сонгоно уу.';

export async function publishResult(
  db: Db,
  storage: FileStorage,
  actor: StaffRow,
  input: { beforeFileId: string; afterFileId: string; title: string },
) {
  const rows = await db
    .select()
    .from(files)
    .where(and(inArray(files.id, [input.beforeFileId, input.afterFileId]), isNull(files.voidedAt)));
  const before = rows.find((f) => f.id === input.beforeFileId);
  const after = rows.find((f) => f.id === input.afterFileId);
  if (!before || !after || before.id === after.id) throw badRequest('invalid_pair', BAD_PAIR);
  if (before.patientId !== after.patientId || before.photoKind !== 'before' || after.photoKind !== 'after') {
    throw badRequest('invalid_pair', BAD_PAIR);
  }
  if (!before.mimeType.startsWith('image/') || !after.mimeType.startsWith('image/')) {
    throw badRequest('invalid_pair', BAD_PAIR);
  }
  if (!(await activeConsent(db, before.patientId))) {
    throw conflict(
      'no_photo_consent',
      'Өвчтөн зургаа вэбсайтад харуулахыг зөвшөөрөөгүй байна. Эхлээд өвчтөний картад зөвшөөрлийг бүртгэнэ үү.',
    );
  }
  // Public copies; the originals stay in the private bucket.
  const id = randomUUID();
  const paths: string[] = [];
  for (const [name, f] of [
    ['before', before],
    ['after', after],
  ] as const) {
    const copy = await resizeToWebp(await storage.download(PATIENT_FILES_BUCKET, f.storagePath), RESULT_WIDTH);
    const path = `site/results/${id}-${name}.webp`;
    await storage.upload(BRANDING_BUCKET, path, copy.data, 'image/webp');
    paths.push(path);
  }
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(siteResults)
      .values({
        id,
        patientId: before.patientId,
        beforeFileId: before.id,
        afterFileId: after.id,
        beforePath: paths[0],
        afterPath: paths[1],
        title: input.title,
        createdBy: actor.id,
      })
      .returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'site_result.publish', 'site_result', row.id, {
      patientId: before.patientId,
      fileIds: [before.id, after.id],
    });
    return row;
  });
}

export async function removeResult(db: Db, actor: StaffRow, id: string, reason: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(siteResults)
      .set({ removedAt: new Date(), removedBy: actor.id, removeReason: reason })
      .where(and(eq(siteResults.id, id), isNull(siteResults.removedAt)))
      .returning();
    if (!row) throw notFound('Үр дүн олдсонгүй. Хуудсаа шинэчилнэ үү.');
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'site_result.remove', 'site_result', row.id, {});
    return row;
  });
}

/** Shown results: not removed, consent still active and both originals still valid. */
export async function visibleResults(db: Executor) {
  const rows = await db
    .select({
      id: siteResults.id,
      title: siteResults.title,
      beforePath: siteResults.beforePath,
      afterPath: siteResults.afterPath,
      patientId: siteResults.patientId,
      beforeFileId: siteResults.beforeFileId,
      afterFileId: siteResults.afterFileId,
      createdAt: siteResults.createdAt,
    })
    .from(siteResults)
    .innerJoin(
      patientPhotoConsents,
      and(eq(patientPhotoConsents.patientId, siteResults.patientId), isNull(patientPhotoConsents.withdrawnAt)),
    )
    .where(isNull(siteResults.removedAt))
    .orderBy(desc(siteResults.createdAt));
  if (rows.length === 0) return [];
  const ids = rows.flatMap((r) => [r.beforeFileId, r.afterFileId]);
  const valid = new Set(
    (
      await db
        .select({ id: files.id })
        .from(files)
        .where(and(inArray(files.id, ids), isNull(files.voidedAt)))
    ).map((f) => f.id),
  );
  return rows.filter((r) => valid.has(r.beforeFileId) && valid.has(r.afterFileId));
}
