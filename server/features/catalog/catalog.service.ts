import { asc, desc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { rooms, servicePriceHistory, services, staff } from '../../db/schema';
import { writeAudit, type Actor } from '../../lib/audit';
import { notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';

const actorOf = (s: StaffRow): Actor => ({ kind: 'staff', id: s.id });

export const listServices = (db: Db) => db.select().from(services).orderBy(asc(services.name));

/** Every price change of one service, newest first, with who made it. */
export async function priceHistory(db: Db, serviceId: string) {
  return db
    .select({
      oldPrice: servicePriceHistory.oldPrice,
      newPrice: servicePriceHistory.newPrice,
      changedAt: servicePriceHistory.changedAt,
      changedByName: staff.fullName,
    })
    .from(servicePriceHistory)
    .innerJoin(staff, eq(staff.id, servicePriceHistory.changedBy))
    .where(eq(servicePriceHistory.serviceId, serviceId))
    .orderBy(desc(servicePriceHistory.changedAt));
}

export const listRooms = (db: Db) => db.select().from(rooms).orderBy(asc(rooms.name));

export async function createService(db: Db, actor: StaffRow, input: { name: string; minutes: number; price: number }) {
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(services).values(input).returning();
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
  input: { name?: string; minutes?: number; price?: number; active?: boolean; noteTemplate?: string },
) {
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(services).where(eq(services.id, id)).for('update');
    if (!before) throw notFound('Үйлчилгээ олдсонгүй.');
    const [row] = Object.keys(input).length
      ? await tx.update(services).set(input).where(eq(services.id, id)).returning()
      : [before];
    if (row.price !== before.price) {
      await tx
        .insert(servicePriceHistory)
        .values({ serviceId: id, oldPrice: before.price, newPrice: row.price, changedBy: actor.id });
    }
    await writeAudit(tx, actorOf(actor), 'service.update', 'service', id, {
      price: { from: before.price, to: row.price },
      minutes: { from: before.minutes, to: row.minutes },
      active: row.active,
      ...(input.noteTemplate !== undefined ? { noteTemplate: true } : {}),
    });
    return row;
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
