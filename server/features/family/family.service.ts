import { and, asc, eq, isNull, or } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { familyLinks, patients } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { badRequest, conflict, notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';
import { listPatientFiles } from '../files/files.repository';
import * as files from '../files/files.service';
import type { FileStorage } from '../../storage/storage';
import type { AccessMode } from '../files/files.service';
import { myAppointments, myInvoices } from '../me/me.service';
import { myTreatment } from '../patient-app/treatment.service';
import { findPatient } from '../patients/patients.repository';

const active = isNull(familyLinks.endedAt);
const personFields = { id: patients.id, fullName: patients.fullName, birthDate: patients.birthDate };

/** Staff view of one patient's family: the children they see and the parents who see them. */
export async function familyOf(db: Db, patientId: string) {
  if (!(await findPatient(db, patientId))) throw notFound('Үйлчлүүлэгч олдсонгүй.');
  const [children, parents] = await Promise.all([
    db
      .select({ linkId: familyLinks.id, ...personFields })
      .from(familyLinks)
      .innerJoin(patients, eq(patients.id, familyLinks.childPatientId))
      .where(and(eq(familyLinks.parentPatientId, patientId), active))
      .orderBy(asc(patients.fullName)),
    db
      .select({ linkId: familyLinks.id, ...personFields })
      .from(familyLinks)
      .innerJoin(patients, eq(patients.id, familyLinks.parentPatientId))
      .where(and(eq(familyLinks.childPatientId, patientId), active))
      .orderBy(asc(patients.fullName)),
  ]);
  return { children, parents };
}

/** Reception or admin links a child to a parent. Never the patient: the clinic checks who is who. */
export async function linkChild(db: Db, actor: StaffRow, parentId: string, childId: string, now: Date) {
  if (parentId === childId)
    throw badRequest('same_patient', 'Өвчтөнийг өөртэй нь холбох боломжгүй. Хүүхдээ сонгоно уу.');
  return db.transaction(async (tx) => {
    const [parent, child] = await Promise.all([findPatient(tx, parentId), findPatient(tx, childId)]);
    if (!parent || !child) throw notFound('Үйлчлүүлэгч олдсонгүй.');
    const [existing] = await tx
      .select({ id: familyLinks.id })
      .from(familyLinks)
      .where(
        and(
          active,
          or(
            and(eq(familyLinks.parentPatientId, parentId), eq(familyLinks.childPatientId, childId)),
            and(eq(familyLinks.parentPatientId, childId), eq(familyLinks.childPatientId, parentId)),
          ),
        ),
      );
    if (existing) throw conflict('already_linked', 'Энэ хоёр аль хэдийн гэр бүлээр холбогдсон байна.');
    const [link] = await tx
      .insert(familyLinks)
      .values({ parentPatientId: parentId, childPatientId: childId, createdBy: actor.id, createdAt: now })
      .returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'family.link', 'family_link', link.id, {
      parentId,
      childId,
    });
    return link;
  });
}

/** Ends a link with a reason; the row stays for history. */
export async function endLink(db: Db, actor: StaffRow, linkId: string, reason: string, now: Date) {
  return db.transaction(async (tx) => {
    const [link] = await tx.select().from(familyLinks).where(eq(familyLinks.id, linkId)).for('update');
    if (!link) throw notFound('Холбоос олдсонгүй.');
    if (link.endedAt) throw conflict('already_ended', 'Энэ холбоос аль хэдийн цуцлагдсан.');
    const [row] = await tx
      .update(familyLinks)
      .set({ endedAt: now, endedBy: actor.id, endReason: reason })
      .where(eq(familyLinks.id, linkId))
      .returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'family.unlink', 'family_link', linkId, { reason });
    return row;
  });
}

/** The children this patient sees. */
export function myChildren(db: Db, parentId: string) {
  return db
    .select(personFields)
    .from(familyLinks)
    .innerJoin(patients, eq(patients.id, familyLinks.childPatientId))
    .where(and(eq(familyLinks.parentPatientId, parentId), active))
    .orderBy(asc(patients.fullName));
}

/** 404 unless `childId` is an active child of `parentId` (no hint whether the patient exists). */
async function mustBeMyChild(db: Db, parentId: string, childId: string) {
  const [row] = await db
    .select(personFields)
    .from(familyLinks)
    .innerJoin(patients, eq(patients.id, familyLinks.childPatientId))
    .where(and(eq(familyLinks.parentPatientId, parentId), eq(familyLinks.childPatientId, childId), active));
  if (!row) throw notFound('Хүүхдийн мэдээлэл олдсонгүй. Ресепшнээр холбуулна уу.');
  return row;
}

/** A child's records for the parent, read only: appointments, treatment, invoices, shared files. */
export async function childOverview(db: Db, parentId: string, childId: string, now: Date) {
  const child = await mustBeMyChild(db, parentId, childId);
  const [appointments, treatment, invoices, fileRows] = await Promise.all([
    myAppointments(db, childId, now),
    myTreatment(db, childId),
    myInvoices(db, childId, now),
    listPatientFiles(db, childId, { sharedOnly: true }),
  ]);
  return { child, appointments, treatment, invoices, files: fileRows.map(files.toFileDto) };
}

/** A link to one shared file of the child; logged as opened by the parent's account. */
export async function childFileLink(
  db: Db,
  storage: FileStorage,
  account: { id: string; patientId: string },
  childId: string,
  fileId: string,
  mode: AccessMode,
) {
  await mustBeMyChild(db, account.patientId, childId);
  return files.linkForPatient(db, storage, { id: account.id, patientId: childId }, fileId, mode);
}
