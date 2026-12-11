import { and, asc, eq, sql } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { invoices, materials, rooms, serviceMaterials, visits } from '../../db/schema';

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

/** What finishing will use: the service's materials with the current stock. */
export async function listServiceMaterials(db: Executor, serviceId: string) {
  return db
    .select({
      id: materials.id,
      name: materials.name,
      unit: materials.unit,
      qty: serviceMaterials.qty,
      stock: materials.qty,
    })
    .from(serviceMaterials)
    .innerJoin(materials, eq(materials.id, serviceMaterials.materialId))
    .where(eq(serviceMaterials.serviceId, serviceId))
    .orderBy(asc(materials.name));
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
