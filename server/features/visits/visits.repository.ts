import { and, eq } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { invoices, rooms, visits } from '../../db/schema';

/** With `lock`, the row stays locked until the transaction ends. */
export async function findVisit(db: Executor, id: string, opts: { lock?: boolean } = {}) {
  const query = db.select().from(visits).where(eq(visits.id, id));
  const [row] = opts.lock ? await query.for('update') : await query;
  return row ?? null;
}

export async function insertVisit(db: Executor, values: typeof visits.$inferInsert) {
  const [row] = await db.insert(visits).values(values).returning();
  return row;
}

export async function updateVisit(db: Executor, id: string, values: Partial<typeof visits.$inferInsert>) {
  const [row] = await db.update(visits).set(values).where(eq(visits.id, id)).returning();
  return row;
}

export async function insertInvoice(db: Executor, values: typeof invoices.$inferInsert) {
  const [row] = await db.insert(invoices).values(values).returning();
  return row;
}

export async function setRoomStatus(db: Executor, roomId: string, status: 'ready' | 'cleaning') {
  await db
    .update(rooms)
    .set({ status })
    .where(and(eq(rooms.id, roomId), eq(rooms.active, true)));
}
