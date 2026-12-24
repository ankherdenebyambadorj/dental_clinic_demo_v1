import { EMPTY_DRAFT, STEPS, nextStep, type BookingOptions, type Draft, type Step } from './flow';
import { isOpenOn } from './format';

export const BOOK_PATH = '/book';

/** A /book link that carries the service or doctor picked on the website. */
export function bookHref(pick: { service?: string; doctor?: string; date?: string }): string {
  const q = new URLSearchParams();
  if (pick.service) q.set('service', pick.service);
  if (pick.doctor) q.set('doctor', pick.doctor);
  if (pick.date) q.set('date', pick.date);
  const s = q.toString();
  return s ? `${BOOK_PATH}?${s}` : BOOK_PATH;
}

/**
 * The draft and first open step for /book?service=…&doctor=…. A doctor fixes the branch.
 * Unknown ids (an old link) are ignored, so the visitor simply answers that question.
 */
export function prefillFromQuery(search: string, options: BookingOptions): { draft: Draft; step: Step } {
  const q = new URLSearchParams(search);
  const service = options.services.find((s) => s.id === q.get('service'));
  const doctor = options.doctors.find((d) => d.id === q.get('doctor'));
  const branch = options.branches.find((b) => b.id === doctor?.branchId);
  const draft: Draft = {
    ...EMPTY_DRAFT,
    serviceId: service?.id ?? null,
    branchId: branch?.id ?? null,
    doctorId: branch && doctor ? doctor.id : null,
  };
  // A day picked on a doctor's page (YYYY-MM-DD) is kept when the branch is open then; the server checks again.
  const day = q.get('date');
  if (branch && day && /^\d{4}-\d{2}-\d{2}$/.test(day) && isOpenOn(branch.hours, day)) draft.date = day;
  const step: Step = draft.branchId === null ? STEPS[0] : nextStep(STEPS[0], draft);
  return { draft, step };
}
