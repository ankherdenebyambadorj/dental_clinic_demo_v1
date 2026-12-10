import { desc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { patientAccounts } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { conflict, notFound } from '../../lib/errors';
import type { Principal, StaffRow } from '../auth/auth.types';
import { findPatient, findPatientsByPhone } from './patients.repository';

/** A signed-in Google user asks to be linked to their patient record. */
export async function requestLink(db: Db, principal: Principal, input: { phone: string; fullName: string }) {
  if (principal.kind === 'staff') {
    throw conflict('staff_account', 'Ажилтны бүртгэлээр үйлчлүүлэгчийн хэсэгт холбогдох боломжгүй.');
  }
  return db.transaction(async (tx) => {
    let account;
    if (principal.kind === 'patient') {
      if (principal.account.status !== 'rejected') {
        throw conflict(
          'already_requested',
          'Таны хүсэлт аль хэдийн илгээгдсэн байна. Ресепшний баталгаажуулалтыг хүлээнэ үү.',
        );
      }
      [account] = await tx
        .update(patientAccounts)
        .set({ ...input, status: 'pending', patientId: null, reviewedAt: null, reviewedBy: null })
        .where(eq(patientAccounts.id, principal.account.id))
        .returning();
    } else {
      [account] = await tx
        .insert(patientAccounts)
        .values({ ...input, authUserId: principal.identity.userId, email: principal.identity.email })
        .returning();
    }
    await writeAudit(tx, { kind: 'patient', id: account.id }, 'patient_link.request', 'patient_account', account.id);
    return account;
  });
}

export async function listByStatus(db: Db, status: 'pending' | 'linked' | 'rejected') {
  const rows = await db
    .select()
    .from(patientAccounts)
    .where(eq(patientAccounts.status, status))
    .orderBy(desc(patientAccounts.createdAt))
    .limit(200);
  return Promise.all(
    rows.map(async (a) => ({
      id: a.id,
      email: a.email,
      phone: a.phone,
      fullName: a.fullName,
      status: a.status,
      patientId: a.patientId,
      createdAt: a.createdAt,
      matches: await findPatientsByPhone(db, a.phone),
    })),
  );
}

export async function review(
  db: Db,
  now: Date,
  actor: StaffRow,
  accountId: string,
  decision: { kind: 'confirm'; patientId: string } | { kind: 'reject' },
) {
  return db.transaction(async (tx) => {
    const [account] = await tx.select().from(patientAccounts).where(eq(patientAccounts.id, accountId)).for('update');
    if (!account) throw notFound('Хүсэлт олдсонгүй.');
    if (account.status !== 'pending')
      throw conflict('already_reviewed', 'Энэ хүсэлтийг аль хэдийн шийдвэрлэсэн байна.');
    if (decision.kind === 'confirm' && !(await findPatient(tx, decision.patientId))) {
      throw notFound('Үйлчлүүлэгч олдсонгүй. Зөв картыг сонгоно уу.');
    }
    const [updated] = await tx
      .update(patientAccounts)
      .set({
        status: decision.kind === 'confirm' ? 'linked' : 'rejected',
        patientId: decision.kind === 'confirm' ? decision.patientId : null,
        reviewedBy: actor.id,
        reviewedAt: now,
      })
      .where(eq(patientAccounts.id, accountId))
      .returning();
    await writeAudit(
      tx,
      { kind: 'staff', id: actor.id },
      `patient_link.${decision.kind}`,
      'patient_account',
      accountId,
      {
        patientId: updated.patientId,
      },
    );
    return updated;
  });
}
