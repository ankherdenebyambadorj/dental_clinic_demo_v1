import { and, eq, inArray } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { patientAccounts } from '../../db/schema';

export async function setReminders(db: Executor, accountId: string, enabled: boolean) {
  const [row] = await db
    .update(patientAccounts)
    .set({ remindersEnabled: enabled })
    .where(eq(patientAccounts.id, accountId))
    .returning({ remindersEnabled: patientAccounts.remindersEnabled });
  return row;
}

/** Patients whose linked app account switched reminder calls off. */
export async function patientsWithoutReminders(db: Executor, patientIds: string[]): Promise<Set<string>> {
  if (patientIds.length === 0) return new Set();
  const rows = await db
    .select({ patientId: patientAccounts.patientId })
    .from(patientAccounts)
    .where(
      and(
        inArray(patientAccounts.patientId, patientIds),
        eq(patientAccounts.status, 'linked'),
        eq(patientAccounts.remindersEnabled, false),
      ),
    );
  return new Set(rows.map((r) => r.patientId).filter((id): id is string => id !== null));
}
