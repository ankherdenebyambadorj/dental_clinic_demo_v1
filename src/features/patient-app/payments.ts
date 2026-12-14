import type { Invoice, NextPayment } from './types';

/** The soonest instalment due across all invoices (overdue first by date), or null. */
export function soonestPayment(invoices: Pick<Invoice, 'nextPayment'>[]): NextPayment | null {
  const due = invoices.flatMap((i) => (i.nextPayment ? [i.nextPayment] : []));
  return due.sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null;
}
