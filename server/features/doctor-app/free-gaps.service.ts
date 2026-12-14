import { and, asc, eq, gt, isNull } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { freeGapOffers, staff } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { timeToMinutes, zonedParts } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';
import { schedule } from './doctor-app.service';

/**
 * "Өвчтөн авч болно": the doctor tells reception about a free gap. The whole range must lie
 * inside one of the doctor's own free gaps (working hours, no appointment, not in the past).
 */
export async function offerGap(db: Db, now: Date, actor: StaffRow, startsAt: Date, endsAt: Date) {
  if (endsAt <= startsAt) throw badRequest('invalid_range', 'Дуусах цаг эхлэх цагаас хойш байна.');
  const start = zonedParts(startsAt);
  const end = zonedParts(endsAt);
  const endMinute = end.date === start.date ? end.minutes : end.minutes === 0 ? 24 * 60 : -1;
  const [day] = await schedule(db, now, actor, start.date, 1);
  const fits = day.gaps.some((g) => timeToMinutes(g.start) <= start.minutes && endMinute <= timeToMinutes(g.end));
  if (!fits || endMinute < 0) {
    throw conflict('not_free', 'Энэ хугацаа таны сул цаг биш байна. Хуваариасаа сул цагаа сонгоно уу.');
  }
  return db.transaction(async (tx) => {
    const [gap] = await tx
      .insert(freeGapOffers)
      .values({ doctorId: actor.id, startsAt, endsAt, createdAt: now })
      .returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'free_gap.offer', 'staff', actor.id, { gapId: gap.id });
    return gap;
  });
}

/** Reception: open offers that have not ended yet, soonest first. */
export async function listOpenGaps(db: Db, now: Date) {
  return db
    .select({
      id: freeGapOffers.id,
      doctorId: freeGapOffers.doctorId,
      doctorName: staff.fullName,
      startsAt: freeGapOffers.startsAt,
      endsAt: freeGapOffers.endsAt,
    })
    .from(freeGapOffers)
    .innerJoin(staff, eq(staff.id, freeGapOffers.doctorId))
    .where(and(isNull(freeGapOffers.dismissedAt), gt(freeGapOffers.endsAt, now)))
    .orderBy(asc(freeGapOffers.startsAt));
}

export async function dismissGap(db: Db, now: Date, actor: StaffRow, id: string) {
  const [row] = await db
    .update(freeGapOffers)
    .set({ dismissedAt: now, dismissedBy: actor.id })
    .where(and(eq(freeGapOffers.id, id), isNull(freeGapOffers.dismissedAt)))
    .returning();
  if (!row) throw notFound('Мэдэгдэл олдсонгүй эсвэл аль хэдийн хаагдсан.');
  return row;
}
