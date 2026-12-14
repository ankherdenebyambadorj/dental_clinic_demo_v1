import type { ToothMark } from './ToothChart';

/** Treated teeth (with a record) and teeth still to treat (in an open plan); "to treat" wins. */
export function toothMarks(records: { tooth: number }[], planned: number[]): Partial<Record<number, ToothMark>> {
  const marks: Partial<Record<number, ToothMark>> = {};
  for (const r of records) marks[r.tooth] = 'done';
  for (const t of planned) marks[t] = 'planned';
  return marks;
}
