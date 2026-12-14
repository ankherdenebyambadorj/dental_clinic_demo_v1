import { and, asc, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Db, Executor } from '../../db/client';
import { patients, services, staff, treatmentPlans, treatmentSteps, visits } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import type { StaffRow } from '../auth/auth.types';
import { assertCanSeePatient } from './patients.access';

/** Plans that still have work to do. */
const OPEN_PLANS = ['draft', 'active'] as const;

/** Planned steps of open plans, in plan and step order. */
function openSteps(db: Executor, patientId: string) {
  return db
    .select({
      planTitle: treatmentPlans.title,
      note: treatmentSteps.note,
      serviceName: services.name,
      tooth: treatmentSteps.tooth,
      price: treatmentSteps.price,
    })
    .from(treatmentSteps)
    .innerJoin(treatmentPlans, eq(treatmentPlans.id, treatmentSteps.planId))
    .leftJoin(services, eq(services.id, treatmentSteps.serviceId))
    .where(
      and(
        eq(treatmentPlans.patientId, patientId),
        inArray(treatmentPlans.status, [...OPEN_PLANS]),
        eq(treatmentSteps.status, 'planned'),
      ),
    )
    .orderBy(asc(treatmentPlans.createdAt), asc(treatmentSteps.seq));
}

/** Teeth that an open plan still has to treat, for the tooth chart colours. */
export async function plannedTeeth(db: Executor, patientId: string): Promise<number[]> {
  const rows = await openSteps(db, patientId);
  return [...new Set(rows.flatMap((r) => (r.tooth === null ? [] : [r.tooth])))].sort((a, b) => a - b);
}

/**
 * "Миний дараагийн өвчтөн": the last finished visit's note (any doctor, so the next one
 * can continue), the next planned step and the note left for the next doctor.
 */
export async function patientSummary(db: Db, actor: StaffRow, patientId: string) {
  const patient = await assertCanSeePatient(db, actor, patientId);
  const [last] = await db
    .select({ finishedAt: visits.finishedAt, note: visits.internalNote, doctorName: staff.fullName })
    .from(visits)
    .innerJoin(staff, eq(staff.id, visits.doctorId))
    .where(and(eq(visits.patientId, patientId), eq(visits.status, 'done'), isNotNull(visits.finishedAt)))
    .orderBy(desc(visits.finishedAt))
    .limit(1);
  const [next] = await openSteps(db, patientId);
  let nextDoctorNote = null;
  if (patient.nextDoctorNote) {
    const author = alias(staff, 'author');
    const [by] = patient.nextDoctorNoteBy
      ? await db.select({ name: author.fullName }).from(author).where(eq(author.id, patient.nextDoctorNoteBy))
      : [];
    nextDoctorNote = { text: patient.nextDoctorNote, byName: by?.name ?? '', at: patient.nextDoctorNoteAt };
  }
  return { lastVisit: last ?? null, nextStep: next ?? null, nextDoctorNote };
}

/** "Дараагийн эмчид": one note per patient, replaced by the latest; empty text clears it. */
export async function setNextDoctorNote(db: Db, now: Date, actor: StaffRow, patientId: string, text: string) {
  return db.transaction(async (tx) => {
    await assertCanSeePatient(tx, actor, patientId);
    const cleared = text.length === 0;
    await tx
      .update(patients)
      .set({
        nextDoctorNote: text,
        nextDoctorNoteBy: cleared ? null : actor.id,
        nextDoctorNoteAt: cleared ? null : now,
        updatedAt: now,
      })
      .where(eq(patients.id, patientId));
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'patient.next_doctor_note', 'patient', patientId, {
      cleared,
    });
    return { text, at: cleared ? null : now };
  });
}
