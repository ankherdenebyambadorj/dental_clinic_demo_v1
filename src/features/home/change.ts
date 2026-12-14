/** "+12%" / "−5%" / "0%" next to a figure; null when the previous period had nothing to compare. */
export function changeText(pct: number | null): string | null {
  if (pct === null) return null;
  const rounded = Math.round(pct);
  if (rounded > 0) return `▲ ${rounded}%`;
  if (rounded < 0) return `▼ ${Math.abs(rounded)}%`;
  return '0%';
}

/** Current month "YYYY-MM" in the clinic time zone, from a clinic-local day "YYYY-MM-DD". */
export const monthOf = (day: string) => day.slice(0, 7);

export function shiftMonthKey(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + (m - 1) + by;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}
