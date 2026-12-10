import { asc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { materials, rooms, services } from '../../db/schema';
import { writeAudit, type Actor } from '../../lib/audit';
import { notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';

const actorOf = (s: StaffRow): Actor => ({ kind: 'staff', id: s.id });

export const listServices = (db: Db) => db.select().from(services).orderBy(asc(services.name));
export const listRooms = (db: Db) => db.select().from(rooms).orderBy(asc(rooms.name));

export async function listMaterials(db: Db) {
  const rows = await db.select().from(materials).orderBy(asc(materials.name));
  return rows.map((m) => ({ ...m, lowStock: m.qty <= m.minQty }));
}

export async function updateService(
  db: Db,
  actor: StaffRow,
  id: string,
  input: { name?: string; minutes?: number; price?: number; active?: boolean },
) {
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(services).where(eq(services.id, id)).for('update');
    if (!before) throw notFound('Үйлчилгээ олдсонгүй.');
    const [row] = await tx.update(services).set(input).where(eq(services.id, id)).returning();
    await writeAudit(tx, actorOf(actor), 'service.update', 'service', id, {
      price: { from: before.price, to: row.price },
      minutes: { from: before.minutes, to: row.minutes },
      active: row.active,
    });
    return row;
  });
}

export async function updateMaterial(db: Db, actor: StaffRow, id: string, input: { qty?: number; minQty?: number }) {
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(materials).where(eq(materials.id, id)).for('update');
    if (!before) throw notFound('Материал олдсонгүй.');
    const [row] = await tx.update(materials).set(input).where(eq(materials.id, id)).returning();
    await writeAudit(tx, actorOf(actor), 'material.update', 'material', id, {
      qty: { from: before.qty, to: row.qty },
      minQty: { from: before.minQty, to: row.minQty },
    });
    return { ...row, lowStock: row.qty <= row.minQty };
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
