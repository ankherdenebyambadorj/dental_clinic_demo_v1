import { and, asc, eq, gte, lt, ne, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { appointments, clinicHolidays } from '../../db/schema';
import { writeAudit, type Actor } from '../../lib/audit';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { zonedParts, zonedToUtc } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';

const actorOf = (s: StaffRow): Actor => ({ kind: 'staff', id: s.id });

/** Holidays from 30 days ago on, so the admin sees the coming ones and the last few. */
export async function listHolidays(db: Db, now: Date) {
  const from = zonedParts(new Date(now.getTime() - 30 * 86_400_000)).date;
  return db.select().from(clinicHolidays).where(gte(clinicHolidays.day, from)).orderBy(asc(clinicHolidays.day));
}

/**
 * Closes the whole clinic (every branch and doctor) for one date. Booking then refuses it.
 * Appointments already on that date are not touched: their count is returned for reception.
 */
export async function addHoliday(db: Db, now: Date, actor: StaffRow, input: { day: string; name: string }) {
  if (input.day < zonedParts(now).date) {
    throw badRequest('date_in_past', 'Өнгөрсөн өдрийг амралтын өдөр болгох боломжгүй. Ирээдүйн өдөр сонгоно уу.');
  }
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(clinicHolidays)
      .values({ ...input, createdBy: actor.id })
      .onConflictDoNothing()
      .returning();
    if (!row) throw conflict('holiday_exists', 'Энэ өдөр аль хэдийн амралтын өдөр байна.');
    const [affected] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(
        and(
          gte(appointments.startsAt, zonedToUtc(input.day, 0)),
          lt(appointments.startsAt, zonedToUtc(input.day, 24 * 60)),
          ne(appointments.status, 'cancelled'),
        ),
      );
    await writeAudit(tx, actorOf(actor), 'holiday.create', 'clinic_holiday', input.day, {
      affectedAppointments: affected.n,
    });
    return { holiday: row, affectedAppointments: affected.n };
  });
}

/** Opens the date again. A holiday is a calendar entry, not a medical or money record. */
export async function removeHoliday(db: Db, actor: StaffRow, day: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx.delete(clinicHolidays).where(eq(clinicHolidays.day, day)).returning();
    if (!row) throw notFound('Амралтын өдөр олдсонгүй.');
    await writeAudit(tx, actorOf(actor), 'holiday.remove', 'clinic_holiday', day);
    return row;
  });
}
