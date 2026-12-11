import { TriangleAlert } from 'lucide-react';

/** The allergy warning shown wherever the doctor sees a patient. Nothing when there is none. */
export function AllergyNote({ allergy }: { allergy: string }) {
  if (!allergy.trim()) return null;
  return (
    <p
      role="alert"
      data-testid="allergy"
      className="flex items-start gap-2 rounded-2xl border border-rose-200/60 bg-rose-500/40 px-3 py-2 text-sm font-medium"
    >
      <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      <span>Харшил: {allergy}</span>
    </p>
  );
}
