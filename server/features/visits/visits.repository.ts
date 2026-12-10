import { and, eq, sql } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { invoices, materials, rooms, serviceMaterials, visits } from '../../db/schema';

export async function findVisit(db: Executor, id: string) {
  const [row] = await db.select().from(visits).where(eq(visits.id, id)).for('update');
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

/** Subtracts the service's materials, never below 0. Returns the updated materials. */
export async function consumeServiceMaterials(db: Executor, serviceId: string) {
  const used = await db.select().from(serviceMaterials).where(eq(serviceMaterials.serviceId, serviceId));
  const updated = [];
  for (const u of used) {
    const [m] = await db
      .update(materials)
      .set({ qty: sql`greatest(${materials.qty} - ${u.qty}, 0)` })
      .where(eq(materials.id, u.materialId))
      .returning();
    updated.push({ ...m, used: u.qty });
  }
  return updated;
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
