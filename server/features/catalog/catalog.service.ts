import { asc, eq, sql } from 'drizzle-orm';
import type { Db, Executor } from '../../db/client';
import { materials, rooms, serviceMaterials, services, stockReceipts } from '../../db/schema';
import { writeAudit, type Actor } from '../../lib/audit';
import { badRequest, notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';

const actorOf = (s: StaffRow): Actor => ({ kind: 'staff', id: s.id });

export interface MaterialUse {
  materialId: string;
  qty: number;
}

export async function listServices(db: Db) {
  const rows = await db.select().from(services).orderBy(asc(services.name));
  const uses = await db.select().from(serviceMaterials);
  return rows.map((s) => ({
    ...s,
    materials: uses.filter((u) => u.serviceId === s.id).map((u) => ({ materialId: u.materialId, qty: u.qty })),
  }));
}

export const listRooms = (db: Db) => db.select().from(rooms).orderBy(asc(rooms.name));

const withLowStock = <T extends { qty: number; minQty: number }>(m: T) => ({ ...m, lowStock: m.qty <= m.minQty });

export async function listMaterials(db: Db) {
  const rows = await db.select().from(materials).orderBy(asc(materials.name));
  return rows.map(withLowStock);
}

async function replaceMaterials(tx: Executor, serviceId: string, uses: MaterialUse[]) {
  const ids = new Set(uses.map((u) => u.materialId));
  if (ids.size !== uses.length) throw badRequest('duplicate_material', 'Нэг материалыг нэг удаа л сонгоно уу.');
  for (const id of ids) {
    const [m] = await tx.select({ id: materials.id }).from(materials).where(eq(materials.id, id));
    if (!m) throw badRequest('invalid_material', 'Материал олдсонгүй. Дахин сонгоно уу.');
  }
  await tx.delete(serviceMaterials).where(eq(serviceMaterials.serviceId, serviceId));
  if (uses.length) await tx.insert(serviceMaterials).values(uses.map((u) => ({ serviceId, ...u })));
}

export async function createService(
  db: Db,
  actor: StaffRow,
  input: { name: string; minutes: number; price: number; materials?: MaterialUse[] },
) {
  return db.transaction(async (tx) => {
    const { materials: uses, ...values } = input;
    const [row] = await tx.insert(services).values(values).returning();
    if (uses) await replaceMaterials(tx, row.id, uses);
    await writeAudit(tx, actorOf(actor), 'service.create', 'service', row.id, {
      price: row.price,
      minutes: row.minutes,
    });
    return row;
  });
}

export async function updateService(
  db: Db,
  actor: StaffRow,
  id: string,
  input: { name?: string; minutes?: number; price?: number; active?: boolean; materials?: MaterialUse[] },
) {
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(services).where(eq(services.id, id)).for('update');
    if (!before) throw notFound('Үйлчилгээ олдсонгүй.');
    const { materials: uses, ...values } = input;
    const [row] = Object.keys(values).length
      ? await tx.update(services).set(values).where(eq(services.id, id)).returning()
      : [before];
    if (uses) await replaceMaterials(tx, id, uses);
    await writeAudit(tx, actorOf(actor), 'service.update', 'service', id, {
      price: { from: before.price, to: row.price },
      minutes: { from: before.minutes, to: row.minutes },
      active: row.active,
      materials: uses ? uses.length : undefined,
    });
    return row;
  });
}

export async function createMaterial(db: Db, actor: StaffRow, input: { name: string; unit: string; minQty: number }) {
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(materials).values(input).returning();
    await writeAudit(tx, actorOf(actor), 'material.create', 'material', row.id, { minQty: row.minQty });
    return withLowStock(row);
  });
}

export async function updateMaterial(
  db: Db,
  actor: StaffRow,
  id: string,
  input: { name?: string; unit?: string; qty?: number; minQty?: number; active?: boolean },
) {
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(materials).where(eq(materials.id, id)).for('update');
    if (!before) throw notFound('Материал олдсонгүй.');
    const [row] = await tx.update(materials).set(input).where(eq(materials.id, id)).returning();
    await writeAudit(tx, actorOf(actor), 'material.update', 'material', id, {
      qty: { from: before.qty, to: row.qty },
      minQty: { from: before.minQty, to: row.minQty },
      fields: Object.keys(input),
    });
    return withLowStock(row);
  });
}

/** A stock receipt ("+10"): kept as a row, then the quantity goes up. */
export async function receiveStock(db: Db, actor: StaffRow, id: string, qty: number) {
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(materials).where(eq(materials.id, id)).for('update');
    if (!before) throw notFound('Материал олдсонгүй.');
    const [receipt] = await tx.insert(stockReceipts).values({ materialId: id, qty, receivedBy: actor.id }).returning();
    const [row] = await tx
      .update(materials)
      .set({ qty: sql`${materials.qty} + ${qty}` })
      .where(eq(materials.id, id))
      .returning();
    await writeAudit(tx, actorOf(actor), 'stock.receipt', 'material', id, {
      receiptId: receipt.id,
      qty,
      from: before.qty,
      to: row.qty,
    });
    return withLowStock(row);
  });
}

export async function markRoomReady(db: Db, actor: StaffRow, id: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx.update(rooms).set({ status: 'ready' }).where(eq(rooms.id, id)).returning();
    if (!row) throw notFound('Өрөө олдсонгүй.');
    await writeAudit(tx, actorOf(actor), 'room.ready', 'room', id);
    return row;
  });
}
