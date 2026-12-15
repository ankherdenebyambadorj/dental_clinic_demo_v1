import { and, desc, eq, isNotNull } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { visitRatings } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { conflict, notFound } from '../../lib/errors';
import { zonedParts } from '../../lib/time';
import type { PlacesProvider } from '../../integrations/places';
import type { StaffRow } from '../auth/auth.types';
import { getSettings } from '../settings/settings.repository';

const PUBLIC_LIMIT = 12;

/** Admin approves (or withdraws) a rating for the website. Only with the patient's consent. */
export async function setApproval(db: Db, actor: StaffRow, visitId: string, approved: boolean, now: Date) {
  return db.transaction(async (tx) => {
    const [rating] = await tx.select().from(visitRatings).where(eq(visitRatings.visitId, visitId)).for('update');
    if (!rating) throw notFound('Үнэлгээ олдсонгүй.');
    if (approved && !rating.publishConsent) {
      throw conflict('no_consent', 'Өвчтөн нийтлэхийг зөвшөөрөөгүй тул вэбсайтад гаргахгүй.');
    }
    const [row] = await tx
      .update(visitRatings)
      .set(
        approved
          ? { approvedAt: rating.approvedAt ?? now, approvedBy: actor.id }
          : { approvedAt: null, approvedBy: null },
      )
      .where(eq(visitRatings.visitId, visitId))
      .returning();
    await writeAudit(
      tx,
      { kind: 'staff', id: actor.id },
      approved ? 'rating.approve' : 'rating.unapprove',
      'visit',
      visitId,
    );
    return row;
  });
}

/**
 * Reviews for the website: only ratings the patient agreed to publish and the admin approved,
 * without any name. Google reviews come from the Places adapter when the admin turned them on.
 */
export async function publicReviews(db: Db, places: PlacesProvider | null | undefined) {
  const rows = await db
    .select({ stars: visitRatings.stars, comment: visitRatings.comment, createdAt: visitRatings.createdAt })
    .from(visitRatings)
    .where(and(eq(visitRatings.publishConsent, true), isNotNull(visitRatings.approvedAt)))
    .orderBy(desc(visitRatings.createdAt))
    .limit(PUBLIC_LIMIT);
  const { googleReviewsEnabled } = await getSettings(db);
  const google = googleReviewsEnabled && places ? await places.reviews() : null;
  return {
    reviews: rows.map((r) => ({ stars: r.stars, comment: r.comment, month: zonedParts(r.createdAt).date.slice(0, 7) })),
    google,
  };
}
