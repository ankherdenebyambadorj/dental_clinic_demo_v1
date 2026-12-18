import { randomInt } from 'node:crypto';
import { and, count, eq, gt, inArray, isNull } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { auditLog, patientLinkCodes, patients, smsLog } from '../../db/schema';
import type { SmsGateway } from '../../integrations/sms';
import { PUBLIC_ACTOR, writeAudit } from '../../lib/audit';
import { AppError, conflict } from '../../lib/errors';
import type { Principal } from '../auth/auth.types';
import { smsSegments } from '../notify/sms-text';
import { getSettings } from '../settings/settings.repository';
import { hash } from './link-codes.service';
import { assertAttemptsLeft, assertCodeSession, linkWithCode, recordFailure } from './sign-in-codes.service';

/**
 * Round 2, change 8: the patient types the phone number reception registered and gets a
 * 6-digit code by SMS. The reply never says whether the number is registered. Limits: 10
 * minutes, one use, a new code ends the earlier ones, 3 requests per device and 3 SMS per
 * patient an hour, 30 requests an hour in all; wrong codes count with the reception codes.
 */
export const SMS_CODE_MINUTES = 10;
const MAX_REQUESTS_PER_DEVICE = 3;
const MAX_SMS_PER_PATIENT = 3;
const MAX_REQUESTS_ALL = 30;
const WINDOW_MS = 60 * 60_000;
const REQUESTED = 'patient_link.sms_code_request';

export const SMS_OFF =
  'Эмнэлэг SMS үйлчилгээгээ асаагаагүй тул утсаар код илгээх боломжгүй. Ресепшнээс 6 оронтой код аваад нэвтэрнэ үү.';

/** The same reply for every number, registered or not. */
export const PHONE_CODE_REPLY = {
  message: 'Энэ дугаар эмнэлэгт бүртгэлтэй бол SMS код илгээлээ. Код ирэхгүй бол ресепшн рүү залгана уу.',
  minutes: SMS_CODE_MINUTES,
};

/** The code is bound to the patient, so the same 6 digits of another patient never match. */
const codeHash = (patientId: string, code: string) => hash(`sms:${patientId}:${code}`);

export async function phoneSignInAvailable(db: Db, sms: SmsGateway | null | undefined): Promise<boolean> {
  return Boolean(sms) && (await getSettings(db)).smsEnabled;
}

async function requestsSince(db: Db, since: Date, authUserId?: string) {
  const [row] = await db
    .select({ n: count() })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.action, REQUESTED),
        gt(auditLog.createdAt, since),
        ...(authUserId ? [eq(auditLog.entityId, authUserId)] : []),
      ),
    );
  return row.n;
}

async function smsSentTo(db: Db, patientId: string, since: Date) {
  const [row] = await db
    .select({ n: count() })
    .from(patientLinkCodes)
    .where(
      and(
        eq(patientLinkCodes.patientId, patientId),
        eq(patientLinkCodes.kind, 'sms'),
        gt(patientLinkCodes.createdAt, since),
      ),
    );
  return row.n;
}

async function sendLogged(db: Db, sms: SmsGateway, price: number, patientId: string, phone: string, text: string) {
  const [log] = await db
    .insert(smsLog)
    .values({ patientId, kind: 'sign_in_code', segments: smsSegments(text), price })
    .returning({ id: smsLog.id });
  try {
    const { providerId } = await sms.send(phone, text);
    await db.update(smsLog).set({ status: 'sent', providerId }).where(eq(smsLog.id, log.id));
  } catch {
    await db.update(smsLog).set({ status: 'failed' }).where(eq(smsLog.id, log.id));
    console.error('[sms] sign-in code failed', log.id);
  }
}

/** Sends a code when the number belongs to exactly one patient; the reply is always the same. */
export async function requestPhoneCode(
  db: Db,
  sms: SmsGateway | null | undefined,
  now: Date,
  principal: Principal,
  phone: string,
) {
  assertCodeSession(principal);
  const settings = await getSettings(db);
  if (!sms || !settings.smsEnabled) throw conflict('sms_off', SMS_OFF);
  const authUserId = principal.identity.userId;
  const since = new Date(now.getTime() - WINDOW_MS);
  if ((await requestsSince(db, since, authUserId)) >= MAX_REQUESTS_PER_DEVICE) {
    throw new AppError(429, 'too_many_codes', 'Олон удаа код хүссэн тул 1 цагийн дараа дахин оролдоно уу.');
  }
  if ((await requestsSince(db, since)) >= MAX_REQUESTS_ALL) {
    throw new AppError(429, 'phone_sign_in_paused', 'Утсаар нэвтрэх түр зогссон байна. Ресепшн рүү залгана уу.');
  }
  // With the server clock's time, which the limits above count from.
  await db.insert(auditLog).values({
    actorKind: 'public',
    actorId: null,
    action: REQUESTED,
    entity: 'auth_user',
    entityId: authUserId,
    details: {},
    createdAt: now,
  });

  const found = await db.select({ id: patients.id }).from(patients).where(eq(patients.phone, phone));
  if (found.length > 1) {
    const text = `${settings.clinicName}: энэ дугаарт хэд хэдэн үйлчлүүлэгч бүртгэлтэй тул ресепшнээс нэвтрэх код авна уу.`;
    await sendLogged(db, sms, settings.smsPrice, found[0].id, phone, text);
    return PHONE_CODE_REPLY;
  }
  const [patient] = found;
  if (!patient || (await smsSentTo(db, patient.id, since)) >= MAX_SMS_PER_PATIENT) return PHONE_CODE_REPLY;

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await db.transaction(async (tx) => {
    await tx
      .update(patientLinkCodes)
      .set({ expiresAt: now })
      .where(
        and(
          eq(patientLinkCodes.patientId, patient.id),
          eq(patientLinkCodes.kind, 'sms'),
          isNull(patientLinkCodes.usedAt),
          gt(patientLinkCodes.expiresAt, now),
        ),
      );
    const [row] = await tx
      .insert(patientLinkCodes)
      .values({
        codeHash: codeHash(patient.id, code),
        patientId: patient.id,
        createdBy: null,
        kind: 'sms',
        expiresAt: new Date(now.getTime() + SMS_CODE_MINUTES * 60_000),
        createdAt: now,
      })
      .returning({ id: patientLinkCodes.id });
    await writeAudit(tx, PUBLIC_ACTOR, 'patient_link.sms_code_create', 'patient', patient.id, {
      codeId: row.id,
    });
  });
  const text = `${settings.clinicName} нэвтрэх код: ${code}. ${SMS_CODE_MINUTES} минут хүчинтэй. Кодыг хэнд ч бүү хэл.`;
  await sendLogged(db, sms, settings.smsPrice, patient.id, phone, text);
  return PHONE_CODE_REPLY;
}

/** The device enters the phone and the SMS code: the account is made and linked at once. */
export async function verifyPhoneCode(db: Db, now: Date, principal: Principal, phone: string, code: string) {
  assertCodeSession(principal);
  const authUserId = principal.identity.userId;
  await assertAttemptsLeft(db, now, authUserId);
  return db.transaction(async (tx) => {
    const candidates = await tx.select().from(patients).where(eq(patients.phone, phone));
    const byHash = new Map(candidates.map((p) => [codeHash(p.id, code), p]));
    const [row] =
      byHash.size === 0
        ? []
        : await tx
            .select()
            .from(patientLinkCodes)
            .where(
              and(
                inArray(patientLinkCodes.codeHash, [...byHash.keys()]),
                eq(patientLinkCodes.kind, 'sms'),
                isNull(patientLinkCodes.usedAt),
                gt(patientLinkCodes.expiresAt, now),
              ),
            )
            .for('update');
    const patient = row && byHash.get(row.codeHash);
    if (!row || !patient) return recordFailure(db, now, authUserId);
    return linkWithCode(tx, now, principal, patient, row, 'patient_link.sms_code_redeem');
  });
}
