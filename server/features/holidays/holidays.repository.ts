import { eq } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { clinicHolidays } from '../../db/schema';

/** The holiday on a clinic-local date (YYYY-MM-DD), if any. */
export async function findHoliday(db: Executor, day: string) {
  const [row] = await db.select().from(clinicHolidays).where(eq(clinicHolidays.day, day));
  return row ?? null;
}

export const isHoliday = async (db: Executor, day: string) => (await findHoliday(db, day)) !== null;
