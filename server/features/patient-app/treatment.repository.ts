import { and, asc, desc, eq, inArray, isNull, ne } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { appointments, services, staff, toothRecords, treatmentPlans, treatmentSteps, visits } from '../../db/schema';

/** Plans the patient may see: drafts stay with the doctor until they are made active. */
export async function listPatientPlans(db: Executor, patientId: string) {
  const plans = await db
    .select({
      id: treatmentPlans.id,
      title: treatmentPlans.title,
      status: treatmentPlans.status,
      createdAt: treatmentPlans.createdAt,
      doctorName: staff.fullName,
    })
    .from(treatmentPlans)
    .innerJoin(staff, eq(staff.id, treatmentPlans.doctorId))
    .where(and(eq(treatmentPlans.patientId, patientId), ne(treatmentPlans.status, 'draft')))
    .orderBy(desc(treatmentPlans.createdAt));
  if (plans.length === 0) return [];
  const steps = await db
    .select({
      id: treatmentSteps.id,
      planId: treatmentSteps.planId,
      seq: treatmentSteps.seq,
      tooth: treatmentSteps.tooth,
      status: treatmentSteps.status,
      price: treatmentSteps.price,
      serviceName: services.name,
    })
    .from(treatmentSteps)
    .leftJoin(services, eq(services.id, treatmentSteps.serviceId))
    .where(
      inArray(
        treatmentSteps.planId,
        plans.map((p) => p.id),
      ),
    )
    .orderBy(asc(treatmentSteps.seq), asc(treatmentSteps.createdAt));
  return plans.map((p) => ({ ...p, steps: steps.filter((s) => s.planId === p.id) }));
}

/** Finished visits with the service, the doctor's advice and the tooth chart entries made during them. */
export async function listPatientHistory(db: Executor, patientId: string) {
  const rows = await db
    .select({
      visitId: visits.id,
      finishedAt: visits.finishedAt,
      advice: visits.patientAdvice,
      startsAt: appointments.startsAt,
      doctorName: staff.fullName,
      serviceName: services.name,
    })
    .from(visits)
    .innerJoin(appointments, eq(appointments.id, visits.appointmentId))
    .innerJoin(staff, eq(staff.id, visits.doctorId))
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .where(and(eq(visits.patientId, patientId), eq(visits.status, 'done')))
    .orderBy(desc(appointments.startsAt));
  if (rows.length === 0) return [];
  const teeth = await db
    .select({
      visitId: toothRecords.visitId,
      tooth: toothRecords.tooth,
      surface: toothRecords.surface,
      condition: toothRecords.condition,
    })
    .from(toothRecords)
    .where(
      and(
        eq(toothRecords.patientId, patientId),
        isNull(toothRecords.voidedAt),
        inArray(
          toothRecords.visitId,
          rows.map((r) => r.visitId),
        ),
      ),
    )
    .orderBy(asc(toothRecords.tooth));
  return rows.map((r) => ({
    visitId: r.visitId,
    date: r.finishedAt ?? r.startsAt,
    doctorName: r.doctorName,
    serviceName: r.serviceName,
    advice: r.advice,
    teeth: teeth
      .filter((t) => t.visitId === r.visitId)
      .map(({ tooth, surface, condition }) => ({ tooth, surface, condition })),
  }));
}
