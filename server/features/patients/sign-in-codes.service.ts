import { randomInt } from 'node:crypto';
import { and, count, eq, gt, isNull } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { auditLog, patientAccounts, patientLinkCodes } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import type { AuditAction } from '../../lib/audit-actions';
import { AppError, badRequest, conflict, notFound } from '../../lib/errors';
import type { Principal, StaffRow } from '../auth/auth.types';
import { getSettings } from '../settings/settings.repository';
import { hash } from './link-codes.service';
import { findPatient } from './patients.repository';

/**
 * Option A of step 2D.1: a patient without Google signs in with a 6-digit code from reception
 * (Supabase anonymous sign-in on the device). 6 digits are easy to type but easy to guess, so:
 * 15 minutes, one use, 5 wrong tries per device an hour, and the whole feature pauses after
 * 20 wrong tries in an hour from anyone.
 */
export const SIGN_IN_CODE_MINUTES = 15;
const MAX_FAILURES_PER_USER = 5;
const MAX_FAILURES_ALL = 20;
const WINDOW_MS = 60 * 60_000;
const FAILED = 'patient_link.signin_code_failed';

export const CODE_SIGN_IN_OFF = 'Кодоор нэвтрэх боломж унтраалттай байна. Админ "Өвчтөн кодоор нэвтрэх"-ийг асаана уу.';

async function assertOn(db: Db) {
  if (!(await getSettings(db)).codeSignInEnabled) throw conflict('code_sign_in_off', CODE_SIGN_IN_OFF);
}

/** Reception: a 6-digit code for one patient. A new code ends the patient's earlier ones. */
export async function createSignInCode(db: Db, now: Date, actor: StaffRow, patientId: string) {
  await assertOn(db);
  if (!(await findPatient(db, patientId))) throw notFound('Үйлчлүүлэгч олдсонгүй.');
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const expiresAt = new Date(now.getTime() + SIGN_IN_CODE_MINUTES * 60_000);
  await db.transaction(async (tx) => {
    await tx
      .update(patientLinkCodes)
      .set({ expiresAt: now })
      .where(
        and(
          eq(patientLinkCodes.patientId, patientId),
          eq(patientLinkCodes.kind, 'sign_in'),
          isNull(patientLinkCodes.usedAt),
          gt(patientLinkCodes.expiresAt, now),
        ),
      );
    const [row] = await tx
      .insert(patientLinkCodes)
      .values({ codeHash: hash(code), patientId, createdBy: actor.id, expiresAt, createdAt: now, kind: 'sign_in' })
      .returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'patient_link.signin_code_create', 'patient', patientId, {
      codeId: row.id,
    });
  });
  return { code, expiresAt };
}

async function failures(db: Db, now: Date, authUserId?: string) {
  const since = new Date(now.getTime() - WINDOW_MS);
  const [row] = await db
    .select({ n: count() })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.action, FAILED),
        gt(auditLog.createdAt, since),
        ...(authUserId ? [eq(auditLog.entityId, authUserId)] : []),
      ),
    );
  return row.n;
}

/** Only a device signed in without Google, and not linked yet, may use a sign-in code. */
export function assertCodeSession(principal: Principal): void {
  if (!principal.identity.anonymous || principal.kind === 'staff') {
    throw conflict(
      'not_code_session',
      'Google-ээр нэвтэрсэн бол ресепшнээс 8 оронтой холбох код авна уу. 6 оронтой код зөвхөн Google-гүй нэвтрэхэд.',
    );
  }
  if (principal.kind === 'patient' && principal.account.status === 'linked') {
    throw conflict('already_linked', 'Таны бүртгэл аль хэдийн холбогдсон байна.');
  }
}

/** 5 wrong codes per device an hour; every code sign-in pauses after 20 wrong codes an hour. */
export async function assertAttemptsLeft(db: Db, now: Date, authUserId: string): Promise<void> {
  if ((await failures(db, now, authUserId)) >= MAX_FAILURES_PER_USER) {
    throw new AppError(429, 'too_many_attempts', 'Олон удаа буруу код оруулсан тул 1 цагийн дараа дахин оролдоно уу.');
  }
  if ((await failures(db, now)) >= MAX_FAILURES_ALL) {
    throw new AppError(
      429,
      'code_sign_in_paused',
      'Кодоор нэвтрэх түр зогссон байна. Түр хүлээгээд дахин оролдох эсвэл ресепшн рүү залгана уу.',
    );
  }
}

/**
 * Outside any transaction, so the failure is kept when the request is refused. The time is
 * the server clock's, which the limits count from.
 */
export async function recordFailure(db: Db, now: Date, authUserId: string): Promise<never> {
  await db.insert(auditLog).values({
    actorKind: 'public',
    actorId: null,
    action: FAILED,
    entity: 'auth_user',
    entityId: authUserId,
    details: {},
    createdAt: now,
  });
  throw badRequest('invalid_code', 'Код буруу эсвэл хугацаа нь дууссан байна. Шинэ код аваад дахин оролдоно уу.');
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Marks the code used and links this device to the patient: a new account or the pending one. */
export async function linkWithCode(
  tx: Tx,
  now: Date,
  principal: Principal,
  patient: { id: string; phone: string; fullName: string },
  code: { id: string; createdBy: string | null },
  action: AuditAction,
) {
  const linked = {
    phone: patient.phone,
    fullName: patient.fullName,
    status: 'linked' as const,
    patientId: patient.id,
    reviewedBy: code.createdBy,
    reviewedAt: now,
  };
  const [account] =
    principal.kind === 'patient'
      ? await tx.update(patientAccounts).set(linked).where(eq(patientAccounts.id, principal.account.id)).returning()
      : await tx
          .insert(patientAccounts)
          .values({ ...linked, authUserId: principal.identity.userId, email: '' })
          .returning();
  await tx
    .update(patientLinkCodes)
    .set({ usedAt: now, usedByAccount: account.id })
    .where(eq(patientLinkCodes.id, code.id));
  await writeAudit(tx, { kind: 'patient', id: account.id }, action, 'patient_account', account.id, { codeId: code.id });
  return account;
}

/** The anonymous device enters the code: a patient account is made and linked at once. */
export async function redeemSignInCode(db: Db, now: Date, principal: Principal, code: string) {
  assertCodeSession(principal);
  await assertOn(db);
  const authUserId = principal.identity.userId;
  await assertAttemptsLeft(db, now, authUserId);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(patientLinkCodes)
      .where(
        and(
          eq(patientLinkCodes.codeHash, hash(code)),
          eq(patientLinkCodes.kind, 'sign_in'),
          isNull(patientLinkCodes.usedAt),
          gt(patientLinkCodes.expiresAt, now),
        ),
      )
      .for('update');
    const patient = row && (await findPatient(tx, row.patientId));
    if (!row || !patient) return recordFailure(db, now, authUserId);
    return linkWithCode(tx, now, principal, patient, row, 'patient_link.signin_code_redeem');
  });
}
