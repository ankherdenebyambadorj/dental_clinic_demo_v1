import { createHash } from 'node:crypto';
import { and, eq, gte, lt, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { rateLimitHits } from '../../db/schema';
import { AppError } from '../../lib/errors';

export interface BookingLimits {
  perIp: number;
  perPhone: number;
  windowMinutes: number;
}

export const DEFAULT_BOOKING_LIMITS: BookingLimits = { perIp: 10, perPhone: 5, windowMinutes: 60 };

const hash = (bucket: string, key: string) => createHash('sha256').update(`${bucket}:${key}`).digest('hex');

/**
 * Counts hits in the database (not in memory), so limits survive restarts.
 * Throws 429 when the limit is passed. Keys are stored only as hashes.
 */
export async function hitRateLimit(
  db: Db,
  now: Date,
  bucket: string,
  key: string,
  limit: number,
  windowMinutes: number,
) {
  const since = new Date(now.getTime() - windowMinutes * 60_000);
  const keyHash = hash(bucket, key);
  const count = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${keyHash}))`);
    await tx.insert(rateLimitHits).values({ bucket, keyHash, createdAt: now });
    await tx.delete(rateLimitHits).where(lt(rateLimitHits.createdAt, new Date(now.getTime() - 86_400_000)));
    const [row] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(rateLimitHits)
      .where(
        and(eq(rateLimitHits.bucket, bucket), eq(rateLimitHits.keyHash, keyHash), gte(rateLimitHits.createdAt, since)),
      );
    return row.n;
  });
  if (count > limit) {
    throw new AppError(
      429,
      'rate_limited',
      'Хэт олон хүсэлт илгээлээ. Түр хүлээгээд дахин оролдоно уу, эсвэл эмнэлэг рүү залгана уу.',
    );
  }
}
