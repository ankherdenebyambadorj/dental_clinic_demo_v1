import { createHash, randomInt } from 'node:crypto';
import { and, count, eq, gt, isNull } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { auditLog, patientAccounts, patientLinkCodes } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { AppError, badRequest, conflict, notFound } from '../../lib/errors';
import type { Principal, StaffRow } from '../auth/auth.types';
import { findPatient } from './patients.repository';

/** Long enough for an older person at the desk, short enough to be useless later. */
export const LINK_CODE_MINUTES = 30;
const MAX_FAILURES = 5;
const FAILURE_WINDOW_MS = 60 * 60_000;
const FAILED = 'patient_link.code_failed';

export const hash = (code: string) => createHash('sha256').update(code).digest('hex');

/** Reception: an 8-digit code for one patient. A new code ends the patient's earlier ones. */
export async function createLinkCode(db: Db, now: Date, actor: StaffRow, patientId: string) {
  if (!(await findPatient(db, patientId))) throw notFound('Үйлчлүүлэгч олдсонгүй.');
  const code = String(randomInt(0, 100_000_000)).padStart(8, '0');
  const expiresAt = new Date(now.getTime() + LINK_CODE_MINUTES * 60_000);
  await db.transaction(async (tx) => {
    await tx
      .update(patientLinkCodes)
      .set({ expiresAt: now })
      .where(
        and(
          eq(patientLinkCodes.patientId, patientId),
          eq(patientLinkCodes.kind, 'link'),
          isNull(patientLinkCodes.usedAt),
          gt(patientLinkCodes.expiresAt, now),
        ),
      );
    const [row] = await tx
      .insert(patientLinkCodes)
      .values({ codeHash: hash(code), patientId, createdBy: actor.id, expiresAt, createdAt: now })
      .returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'patient_link.code_create', 'patient', patientId, {
      codeId: row.id,
    });
  });
  return { code, expiresAt };
}

async function recentFailures(db: Db, now: Date, authUserId: string) {
  const [row] = await db
    .select({ n: count() })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.action, FAILED),
        eq(auditLog.entityId, authUserId),
        gt(auditLog.createdAt, new Date(now.getTime() - FAILURE_WINDOW_MS)),
      ),
    );
  return row.n;
}

/**
 * The signed-in user enters the code: their account is linked at once (reception already knows
 * the person). Works once, before it expires; five wrong codes in an hour lock the user out.
 */
export async function redeemLinkCode(db: Db, now: Date, principal: Principal, code: string) {
  if (principal.kind === 'staff') {
    throw conflict('staff_account', 'Ажилтны бүртгэлээр үйлчлүүлэгчийн хэсэгт холбогдох боломжгүй.');
  }
  if (principal.kind === 'patient' && principal.account.status === 'linked') {
    throw conflict('already_linked', 'Таны бүртгэл аль хэдийн холбогдсон байна.');
  }
  const authUserId = principal.identity.userId;
  if ((await recentFailures(db, now, authUserId)) >= MAX_FAILURES) {
    throw new AppError(429, 'too_many_attempts', 'Олон удаа буруу код оруулсан тул 1 цагийн дараа дахин оролдоно уу.');
  }
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(patientLinkCodes)
      .where(
        and(
          eq(patientLinkCodes.codeHash, hash(code)),
          eq(patientLinkCodes.kind, 'link'),
          isNull(patientLinkCodes.usedAt),
          gt(patientLinkCodes.expiresAt, now),
        ),
      )
      .for('update');
    const patient = row && (await findPatient(tx, row.patientId));
    if (!row || !patient) {
      await writeAudit(db, { kind: 'public', id: null }, FAILED, 'auth_user', authUserId);
      throw badRequest('invalid_code', 'Код буруу эсвэл хугацаа нь дууссан байна. Ресепшнээс шинэ код аваарай.');
    }
    const linked = {
      phone: patient.phone,
      fullName: patient.fullName,
      status: 'linked' as const,
      patientId: patient.id,
      reviewedBy: row.createdBy,
      reviewedAt: now,
    };
    const [account] =
      principal.kind === 'patient'
        ? await tx.update(patientAccounts).set(linked).where(eq(patientAccounts.id, principal.account.id)).returning()
        : await tx
            .insert(patientAccounts)
            .values({ ...linked, authUserId, email: principal.identity.email })
            .returning();
    await tx
      .update(patientLinkCodes)
      .set({ usedAt: now, usedByAccount: account.id })
      .where(eq(patientLinkCodes.id, row.id));
    await writeAudit(
      tx,
      { kind: 'patient', id: account.id },
      'patient_link.code_redeem',
      'patient_account',
      account.id,
      {
        codeId: row.id,
      },
    );
    return account;
  });
}
