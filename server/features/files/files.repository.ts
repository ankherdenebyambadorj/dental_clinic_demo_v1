import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { fileAccessLog, files } from '../../db/schema';

export type FileRow = typeof files.$inferSelect;

export async function insertFile(db: Executor, values: typeof files.$inferInsert) {
  const [row] = await db.insert(files).values(values).returning();
  return row;
}

export async function findFile(db: Executor, id: string) {
  const [row] = await db
    .select()
    .from(files)
    .where(and(eq(files.id, id), isNull(files.voidedAt)));
  return row ?? null;
}

export async function listPatientFiles(db: Executor, patientId: string, opts: { sharedOnly: boolean }) {
  return db
    .select()
    .from(files)
    .where(
      and(
        eq(files.patientId, patientId),
        isNull(files.voidedAt),
        opts.sharedOnly ? eq(files.sharedWithPatient, true) : undefined,
      ),
    )
    .orderBy(desc(files.createdAt));
}

export async function setShared(db: Executor, id: string, shared: boolean) {
  const [row] = await db.update(files).set({ sharedWithPatient: shared }).where(eq(files.id, id)).returning();
  return row;
}

export async function logAccess(db: Executor, values: typeof fileAccessLog.$inferInsert) {
  await db.insert(fileAccessLog).values(values);
}
