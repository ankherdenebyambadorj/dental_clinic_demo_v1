import { and, avg, count, desc, eq, gte, isNull, lt } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { appointments, patients, services, staff, visitRatings, visits } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { conflict, notFound } from '../../lib/errors';
import { monthRange } from '../money-ops/month';
import { getSettings } from '../settings/settings.repository';

/** Ratings of 4 or 5 stars also show the clinic's Google review link. */
export const HIGH_RATING = 4;
const ASK_DAYS = 30;

/** The patient's latest finished visit of the last 30 days that has no rating yet, or null. */
export async function pendingRating(db: Db, patientId: string, now: Date) {
  const since = new Date(now.getTime() - ASK_DAYS * 86_400_000);
  const [row] = await db
    .select({
      id: visits.id,
      finishedAt: visits.finishedAt,
      doctorName: staff.fullName,
      serviceName: services.name,
    })
    .from(visits)
    .innerJoin(appointments, eq(appointments.id, visits.appointmentId))
    .innerJoin(staff, eq(staff.id, visits.doctorId))
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .leftJoin(visitRatings, eq(visitRatings.visitId, visits.id))
    .where(
      and(
        eq(visits.patientId, patientId),
        eq(visits.status, 'done'),
        gte(visits.finishedAt, since),
        isNull(visitRatings.visitId),
      ),
    )
    .orderBy(desc(visits.finishedAt))
    .limit(1);
  return row ?? null;
}

export async function rateVisit(
  db: Db,
  account: { id: string; patientId: string },
  visitId: string,
  input: { stars: number; comment: string; publish: boolean },
  now: Date,
) {
  const result = await db.transaction(async (tx) => {
    const [visit] = await tx.select().from(visits).where(eq(visits.id, visitId));
    if (!visit || visit.patientId !== account.patientId) throw notFound('Үзлэг олдсонгүй.');
    if (visit.status !== 'done') throw conflict('not_finished', 'Үзлэг дууссаны дараа үнэлнэ үү.');
    const [rating] = await tx
      .insert(visitRatings)
      .values({
        visitId,
        patientId: visit.patientId,
        doctorId: visit.doctorId,
        stars: input.stars,
        comment: input.comment,
        publishConsent: input.publish,
        createdAt: now,
      })
      .onConflictDoNothing()
      .returning();
    if (!rating) throw conflict('already_rated', 'Энэ үзлэгийг аль хэдийн үнэлсэн байна. Баярлалаа!');
    await writeAudit(tx, { kind: 'patient', id: account.id }, 'rating.create', 'visit', visitId, {
      stars: input.stars,
      publish: input.publish,
    });
    return rating;
  });
  const { googleReviewUrl } = await getSettings(db);
  return { rating: result, googleReviewUrl: result.stars >= HIGH_RATING && googleReviewUrl ? googleReviewUrl : null };
}

/** Admin list for one clinic month, newest first, with the average. */
export async function monthRatings(db: Db, month: string) {
  const { start, end } = monthRange(month);
  const inMonth = and(gte(visitRatings.createdAt, start), lt(visitRatings.createdAt, end));
  const [ratings, [totals]] = await Promise.all([
    db
      .select({
        visitId: visitRatings.visitId,
        stars: visitRatings.stars,
        comment: visitRatings.comment,
        publishConsent: visitRatings.publishConsent,
        approvedAt: visitRatings.approvedAt,
        createdAt: visitRatings.createdAt,
        patientName: patients.fullName,
        doctorName: staff.fullName,
      })
      .from(visitRatings)
      .innerJoin(patients, eq(patients.id, visitRatings.patientId))
      .innerJoin(staff, eq(staff.id, visitRatings.doctorId))
      .where(inMonth)
      .orderBy(desc(visitRatings.createdAt)),
    db
      .select({ count: count(), average: avg(visitRatings.stars) })
      .from(visitRatings)
      .where(inMonth),
  ]);
  const average = totals.average === null ? null : Math.round(Number(totals.average) * 10) / 10;
  return { month, count: totals.count, average, ratings };
}
