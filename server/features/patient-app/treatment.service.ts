import type { Executor } from '../../db/client';
import { listPatientHistory, listPatientPlans } from './treatment.repository';

export type Treatment = Awaited<ReturnType<typeof myTreatment>>;

/** Progress counts steps of active plans; cancelled steps do not count. */
export function treatmentProgress(plans: { status: string; steps: { status: string }[] }[]) {
  const steps = plans
    .filter((p) => p.status === 'active')
    .flatMap((p) => p.steps.filter((s) => s.status !== 'cancelled'));
  return { done: steps.filter((s) => s.status === 'done').length, total: steps.length };
}

/** The patient's own plans and history. Internal notes are never selected. */
export async function myTreatment(db: Executor, patientId: string) {
  const plans = await listPatientPlans(db, patientId);
  return {
    plans: plans.map((p) => ({ ...p, steps: p.steps.map(({ planId: _planId, ...s }) => s) })),
    progress: treatmentProgress(plans),
    history: await listPatientHistory(db, patientId),
  };
}
