import { createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { patients, uploadLinks } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { AppError, forbidden, notFound } from '../../lib/errors';
import { addMinutes } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';
import { assertCanSeePatient } from '../patients/patients.access';

/** How long the QR code on the screen keeps working. */
export const UPLOAD_LINK_MINUTES = 15;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** "QR-аар утаснаас": a short-lived link for this staff member's own signed-in phone. */
export async function createUploadLink(db: Db, now: Date, actor: StaffRow, patientId: string, visitId: string | null) {
  await assertCanSeePatient(db, actor, patientId);
  const token = randomBytes(32).toString('base64url');
  const expiresAt = addMinutes(now, UPLOAD_LINK_MINUTES);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(uploadLinks)
      .values({ tokenHash: hashToken(token), patientId, visitId, createdBy: actor.id, expiresAt, createdAt: now })
      .returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'upload_link.create', 'patient', patientId, {
      linkId: row.id,
    });
    return { token, expiresAt, path: `/staff/upload/${token}` };
  });
}

/** The link must exist, belong to the signed-in staff member and still be fresh. */
export async function useUploadLink(db: Db, now: Date, actor: StaffRow, token: string) {
  const [link] = await db
    .select()
    .from(uploadLinks)
    .where(eq(uploadLinks.tokenHash, hashToken(token)));
  if (!link) throw notFound('Холбоос олдсонгүй. Компьютер дээрээс шинэ QR код үүсгэнэ үү.');
  if (link.createdBy !== actor.id) {
    throw forbidden('not_link_owner', 'Энэ QR кодыг үүсгэсэн ажилтан өөрийн утаснаас нээнэ үү.');
  }
  if (link.expiresAt <= now) {
    throw new AppError(410, 'link_expired', 'QR кодын хугацаа дууссан. Компьютер дээрээс шинэ код үүсгэнэ үү.');
  }
  const [patient] = await db
    .select({ fullName: patients.fullName })
    .from(patients)
    .where(eq(patients.id, link.patientId));
  return { link, patientName: patient?.fullName ?? '' };
}
