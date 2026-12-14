import { asc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { services } from '../../db/schema';
import { addMinutes, zonedParts, zonedToUtc } from '../../lib/time';
import * as repo from './booking.repository';
import { freeSlots, type SlotQuery } from './booking.service';

/** How far "nearest free time" looks ahead. */
export const NEAREST_SEARCH_DAYS = 14;

export interface NearestSlot {
  /** Clinic-local YYYY-MM-DD. */
  date: string;
  startsAt: string;
  time: string;
}

/** The first free start time from today on, with the same rules as the booking page. */
export async function firstFreeSlot(db: Db, now: Date, q: Omit<SlotQuery, 'date'>): Promise<NearestSlot | null> {
  const today = zonedParts(now).date;
  for (let n = 0; n < NEAREST_SEARCH_DAYS; n += 1) {
    const date = zonedParts(addMinutes(zonedToUtc(today, 12 * 60), n * 24 * 60)).date;
    const [first] = await freeSlots(db, now, { ...q, date });
    if (first) return { date, ...first };
  }
  return null;
}

/** Each doctor's nearest free time at their branch, for the shortest active service. */
export async function doctorNearest(db: Db, now: Date) {
  const [shortest] = await db
    .select({ id: services.id })
    .from(services)
    .where(eq(services.active, true))
    .orderBy(asc(services.minutes), asc(services.name))
    .limit(1);
  if (!shortest) return [];
  const doctors = await repo.listActiveDoctors(db);
  const items: { doctorId: string; startsAt: string }[] = [];
  for (const d of doctors) {
    if (!d.branchId) continue;
    const slot = await firstFreeSlot(db, now, { branchId: d.branchId, serviceId: shortest.id, doctorId: d.id });
    if (slot) items.push({ doctorId: d.id, startsAt: slot.startsAt });
  }
  return items;
}
