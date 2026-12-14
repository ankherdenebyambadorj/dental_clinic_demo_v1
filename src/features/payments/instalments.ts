
export interface InstalmentRow {
  dueDate: string;
  amount: string;
}

/** Same day of the month, n months later (clamped to the month's last day). */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return first.toISOString().slice(0, 10);
}

/** A first draft: n monthly parts from a month after today; the last part takes the remainder. */
export function draftInstalments(balance: number, parts: number, today: string): InstalmentRow[] {
  const base = Math.floor(balance / parts);
  return Array.from({ length: parts }, (_, i) => ({
    dueDate: addMonths(today, i + 1),
    amount: String(i === parts - 1 ? balance - base * (parts - 1) : base),
  }));
}
