import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../../db/client';
import {
  appointments,
  invoices,
  patients,
  services,
  staff,
  treatmentPlans,
  treatmentSteps,
  visits,
} from '../../db/schema';
import { writeAudit, type Actor } from '../../lib/audit';
import { badRequest, conflict, notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';
import { assertCanSeePatient } from '../patients/patients.access';
import { invoiceTotals } from '../payments/payments.repository';
import { invoiceBalance } from '../payments/money-rules';
import { DEFAULT_CLINIC_NAME } from '../clinic/clinic.service';
import { getSettings } from '../settings/settings.repository';
import { renderPlanPdf } from './plan-pdf';

const actorOf = (s: StaffRow): Actor => ({ kind: 'staff', id: s.id });
type PlanStatus = 'draft' | 'active' | 'done' | 'cancelled';
type StepStatus = 'planned' | 'done' | 'cancelled';

export async function listPlans(db: Db, actor: StaffRow, status: PlanStatus, patientId?: string) {
  const plans = await db
    .select({ plan: treatmentPlans, patientName: patients.fullName, doctorName: staff.fullName })
    .from(treatmentPlans)
    .innerJoin(patients, eq(patients.id, treatmentPlans.patientId))
    .innerJoin(staff, eq(staff.id, treatmentPlans.doctorId))
    .where(
      and(
        eq(treatmentPlans.status, status),
        patientId ? eq(treatmentPlans.patientId, patientId) : undefined,
        actor.role === 'doctor' ? eq(treatmentPlans.doctorId, actor.id) : undefined,
      ),
    )
    .orderBy(desc(treatmentPlans.createdAt));
  const ids = plans.map((p) => p.plan.id);
  const steps = ids.length
    ? await db
        .select({ step: treatmentSteps, serviceName: services.name })
        .from(treatmentSteps)
        .leftJoin(services, eq(services.id, treatmentSteps.serviceId))
        .where(inArray(treatmentSteps.planId, ids))
        .orderBy(asc(treatmentSteps.seq))
    : [];
  return plans.map(({ plan, patientName, doctorName }) => ({
    ...plan,
    patientName,
    doctorName,
    steps: steps.filter((s) => s.step.planId === plan.id).map((s) => ({ ...s.step, serviceName: s.serviceName })),
  }));
}

export async function createPlan(db: Db, actor: StaffRow, input: { patientId: string; title: string }) {
  return db.transaction(async (tx) => {
    await assertCanSeePatient(tx, actor, input.patientId);
    const [plan] = await tx
      .insert(treatmentPlans)
      .values({
        ...input,
        doctorId: actor.role === 'doctor' ? actor.id : await latestDoctorOf(tx, input.patientId),
        status: 'active',
      })
      .returning();
    await writeAudit(tx, actorOf(actor), 'plan.create', 'treatment_plan', plan.id, { patientId: input.patientId });
    return plan;
  });
}

/** Admin-created plans belong to the patient's latest doctor. */
async function latestDoctorOf(tx: Parameters<Parameters<Db['transaction']>[0]>[0], patientId: string) {
  const [last] = await tx
    .select({ doctorId: appointments.doctorId })
    .from(appointments)
    .where(eq(appointments.patientId, patientId))
    .orderBy(desc(appointments.startsAt))
    .limit(1);
  if (!last) throw badRequest('no_doctor', 'Энэ үйлчлүүлэгчид эмчтэй цаг байхгүй. Эхлээд цаг захиална уу.');
  return last.doctorId;
}

async function mustFindPlan(db: Db, actor: StaffRow, id: string) {
  const [plan] = await db.select().from(treatmentPlans).where(eq(treatmentPlans.id, id));
  if (!plan) throw notFound('Эмчилгээний төлөвлөгөө олдсонгүй.');
  await assertCanSeePatient(db, actor, plan.patientId);
  if (actor.role === 'doctor' && plan.doctorId !== actor.id) {
    throw conflict('not_your_plan', 'Энэ төлөвлөгөө өөр эмчийнх байна.');
  }
  return plan;
}

export async function addStep(
  db: Db,
  actor: StaffRow,
  planId: string,
  input: { serviceId?: string; tooth?: number; note?: string; price?: number },
) {
  const plan = await mustFindPlan(db, actor, planId);
  if (plan.status !== 'active') throw conflict('plan_closed', 'Дууссан төлөвлөгөөнд алхам нэмэх боломжгүй.');
  return db.transaction(async (tx) => {
    let price = input.price ?? 0;
    if (input.serviceId) {
      const [svc] = await tx.select().from(services).where(eq(services.id, input.serviceId));
      if (!svc) throw badRequest('invalid_service', 'Үйлчилгээ олдсонгүй.');
      price = input.price ?? svc.price;
    }
    const existing = await tx.select().from(treatmentSteps).where(eq(treatmentSteps.planId, planId));
    const [step] = await tx
      .insert(treatmentSteps)
      .values({
        planId,
        serviceId: input.serviceId ?? null,
        tooth: input.tooth ?? null,
        note: input.note ?? '',
        price,
        seq: existing.length + 1,
      })
      .returning();
    await writeAudit(tx, actorOf(actor), 'plan.step_create', 'treatment_step', step.id, { planId, price });
    return step;
  });
}

export async function setStepStatus(db: Db, actor: StaffRow, stepId: string, status: StepStatus) {
  const [step] = await db.select().from(treatmentSteps).where(eq(treatmentSteps.id, stepId));
  if (!step) throw notFound('Алхам олдсонгүй.');
  await mustFindPlan(db, actor, step.planId);
  return db.transaction(async (tx) => {
    const [row] = await tx.update(treatmentSteps).set({ status }).where(eq(treatmentSteps.id, stepId)).returning();
    await writeAudit(tx, actorOf(actor), 'plan.step_status', 'treatment_step', stepId, { status });
    return row;
  });
}

export async function setPlanStatus(db: Db, actor: StaffRow, planId: string, status: 'done' | 'cancelled') {
  const plan = await mustFindPlan(db, actor, planId);
  if (plan.status !== 'active') throw conflict('plan_closed', 'Энэ төлөвлөгөө аль хэдийн хаагдсан байна.');
  return db.transaction(async (tx) => {
    const [row] = await tx.update(treatmentPlans).set({ status }).where(eq(treatmentPlans.id, planId)).returning();
    await writeAudit(tx, actorOf(actor), `plan.${status === 'done' ? 'finish' : 'cancel'}`, 'treatment_plan', planId);
    return row;
  });
}

/** Finished visits with their invoice and balance (doctors: own visits, no money). */
export async function finishedVisits(db: Db, actor: StaffRow, since: Date) {
  const rows = await db
    .select({
      visit: visits,
      patientName: patients.fullName,
      doctorName: staff.fullName,
      serviceName: services.name,
      invoiceId: invoices.id,
      total: invoices.total,
    })
    .from(visits)
    .innerJoin(appointments, eq(appointments.id, visits.appointmentId))
    .innerJoin(patients, eq(patients.id, visits.patientId))
    .innerJoin(staff, eq(staff.id, visits.doctorId))
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .leftJoin(invoices, eq(invoices.visitId, visits.id))
    .where(and(eq(visits.status, 'done'), actor.role === 'doctor' ? eq(visits.doctorId, actor.id) : undefined))
    .orderBy(desc(visits.finishedAt))
    .limit(100);
  return Promise.all(
    rows
      .filter((r) => !r.visit.finishedAt || r.visit.finishedAt >= since)
      .map(async (r) => {
        const money =
          r.invoiceId && r.total !== null && actor.role !== 'doctor'
            ? await invoiceTotals(db, r.invoiceId).then((t) => ({
                ...t,
                balance: invoiceBalance({ total: r.total ?? 0, ...t }),
              }))
            : null;
        return {
          id: r.visit.id,
          patientId: r.visit.patientId,
          finishedAt: r.visit.finishedAt,
          patientName: r.patientName,
          doctorName: r.doctorName,
          serviceName: r.serviceName,
          invoiceId: actor.role === 'doctor' ? null : r.invoiceId,
          total: actor.role === 'doctor' ? null : r.total,
          paid: money?.paid ?? null,
          balance: money?.balance ?? null,
        };
      }),
  );
}

/** The plan as a PDF for the patient. Downloading it is a file download, so it is audited. */
export async function planPdf(db: Db, now: Date, actor: StaffRow, planId: string) {
  const [row] = await db
    .select({ plan: treatmentPlans, patientName: patients.fullName, doctorName: staff.fullName })
    .from(treatmentPlans)
    .innerJoin(patients, eq(patients.id, treatmentPlans.patientId))
    .innerJoin(staff, eq(staff.id, treatmentPlans.doctorId))
    .where(eq(treatmentPlans.id, planId));
  if (!row) throw notFound('Төлөвлөгөө олдсонгүй.');
  await assertCanSeePatient(db, actor, row.plan.patientId);
  const steps = await db
    .select({ step: treatmentSteps, serviceName: services.name })
    .from(treatmentSteps)
    .leftJoin(services, eq(services.id, treatmentSteps.serviceId))
    .where(eq(treatmentSteps.planId, planId))
    .orderBy(asc(treatmentSteps.seq));
  const clinic = await getSettings(db);
  const pdf = await renderPlanPdf({
    clinicName: clinic.clinicName.trim() || DEFAULT_CLINIC_NAME,
    clinicPhone: clinic.clinicPhone || null,
    patientName: row.patientName,
    doctorName: row.doctorName,
    title: row.plan.title,
    generatedAt: now,
    steps: steps.map((s) => ({ ...s.step, serviceName: s.serviceName })),
  });
  await writeAudit(db, actorOf(actor), 'plan.pdf_download', 'patient', row.plan.patientId, { planId });
  return pdf;
}
