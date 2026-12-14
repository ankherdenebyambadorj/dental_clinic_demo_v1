import { and, asc, desc, eq, gte, isNotNull } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { faqs, posts, promotions } from '../../db/schema';
import { writeAudit, type Actor } from '../../lib/audit';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { zonedParts } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';

const actorOf = (s: StaffRow): Actor => ({ kind: 'staff', id: s.id });

export type FaqInput = { question: string; answer: string; questionEn: string; answerEn: string; sortOrder: number };
export type PromotionInput = { title: string; body: string; titleEn: string; bodyEn: string; endsOn: string };
export type PostInput = {
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  titleEn: string;
  excerptEn: string;
  bodyEn: string;
};

// ---- FAQ ----

export const listFaqs = (db: Db) => db.select().from(faqs).orderBy(asc(faqs.sortOrder), asc(faqs.createdAt));

export const publicFaqs = (db: Db) =>
  db
    .select({
      id: faqs.id,
      question: faqs.question,
      answer: faqs.answer,
      questionEn: faqs.questionEn,
      answerEn: faqs.answerEn,
    })
    .from(faqs)
    .where(eq(faqs.active, true))
    .orderBy(asc(faqs.sortOrder), asc(faqs.createdAt));

export async function createFaq(db: Db, actor: StaffRow, input: FaqInput, now: Date) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(faqs)
      .values({ ...input, createdAt: now, updatedAt: now })
      .returning();
    await writeAudit(tx, actorOf(actor), 'faq.create', 'faq', row.id);
    return row;
  });
}

export async function updateFaq(
  db: Db,
  actor: StaffRow,
  id: string,
  input: Partial<FaqInput & { active: boolean }>,
  now: Date,
) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(faqs)
      .set({ ...input, updatedAt: now })
      .where(eq(faqs.id, id))
      .returning();
    if (!row) throw notFound('Асуулт олдсонгүй.');
    await writeAudit(tx, actorOf(actor), 'faq.update', 'faq', id, { fields: Object.keys(input) });
    return row;
  });
}

// ---- Promotions ----

const today = (now: Date) => zonedParts(now).date;

export async function listPromotions(db: Db, now: Date) {
  const rows = await db.select().from(promotions).orderBy(desc(promotions.endsOn));
  const day = today(now);
  return rows.map((p) => ({ ...p, expired: p.endsOn < day }));
}

/** Active ones until the end of their last day in clinic time; expired ones hide themselves. */
export const publicPromotions = (db: Db, now: Date) =>
  db
    .select({
      id: promotions.id,
      title: promotions.title,
      body: promotions.body,
      titleEn: promotions.titleEn,
      bodyEn: promotions.bodyEn,
      endsOn: promotions.endsOn,
    })
    .from(promotions)
    .where(and(eq(promotions.active, true), gte(promotions.endsOn, today(now))))
    .orderBy(asc(promotions.endsOn));

function assertFuture(endsOn: string | undefined, now: Date) {
  if (endsOn !== undefined && endsOn < today(now)) {
    throw badRequest('ends_in_past', 'Дуусах өдөр өнөөдөр эсвэл түүнээс хойш байна.');
  }
}

export async function createPromotion(db: Db, actor: StaffRow, input: PromotionInput, now: Date) {
  assertFuture(input.endsOn, now);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(promotions)
      .values({ ...input, createdAt: now, updatedAt: now })
      .returning();
    await writeAudit(tx, actorOf(actor), 'promotion.create', 'promotion', row.id, { endsOn: input.endsOn });
    return row;
  });
}

export async function updatePromotion(
  db: Db,
  actor: StaffRow,
  id: string,
  input: Partial<PromotionInput & { active: boolean }>,
  now: Date,
) {
  assertFuture(input.endsOn, now);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(promotions)
      .set({ ...input, updatedAt: now })
      .where(eq(promotions.id, id))
      .returning();
    if (!row) throw notFound('Урамшуулал олдсонгүй.');
    await writeAudit(tx, actorOf(actor), 'promotion.update', 'promotion', id, { fields: Object.keys(input) });
    return row;
  });
}

// ---- Blog ----

export const listPosts = (db: Db) => db.select().from(posts).orderBy(desc(posts.createdAt));

const published = isNotNull(posts.publishedAt);
const summary = {
  slug: posts.slug,
  title: posts.title,
  excerpt: posts.excerpt,
  titleEn: posts.titleEn,
  excerptEn: posts.excerptEn,
  publishedAt: posts.publishedAt,
};

export const publicPosts = (db: Db) => db.select(summary).from(posts).where(published).orderBy(desc(posts.publishedAt));

export async function publicPost(db: Db, slug: string) {
  const [row] = await db
    .select({ ...summary, body: posts.body, bodyEn: posts.bodyEn })
    .from(posts)
    .where(and(eq(posts.slug, slug), published));
  return row ?? null;
}

const SLUG_TAKEN = 'Ийм хаягтай (slug) нийтлэл байна. Өөр хаяг сонгоно уу.';
const isUniqueViolation = (err: unknown) =>
  typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === '23505';

async function guardSlug<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    const cause = err instanceof Error && 'cause' in err ? err.cause : err;
    if (isUniqueViolation(err) || isUniqueViolation(cause)) throw conflict('slug_taken', SLUG_TAKEN);
    throw err;
  }
}

export async function createPost(db: Db, actor: StaffRow, input: PostInput & { publish: boolean }, now: Date) {
  const { publish, ...fields } = input;
  return guardSlug(() =>
    db.transaction(async (tx) => {
      const [row] = await tx
        .insert(posts)
        .values({ ...fields, publishedAt: publish ? now : null, createdBy: actor.id, createdAt: now, updatedAt: now })
        .returning();
      await writeAudit(tx, actorOf(actor), publish ? 'post.publish' : 'post.create', 'post', row.id, {
        slug: row.slug,
      });
      return row;
    }),
  );
}

export async function updatePost(
  db: Db,
  actor: StaffRow,
  id: string,
  input: Partial<PostInput & { publish: boolean }>,
  now: Date,
) {
  const { publish, ...fields } = input;
  return guardSlug(() =>
    db.transaction(async (tx) => {
      const [before] = await tx.select().from(posts).where(eq(posts.id, id)).for('update');
      if (!before) throw notFound('Нийтлэл олдсонгүй.');
      const publishedAt = publish === undefined ? before.publishedAt : publish ? (before.publishedAt ?? now) : null;
      const [row] = await tx
        .update(posts)
        .set({ ...fields, publishedAt, updatedAt: now })
        .where(eq(posts.id, id))
        .returning();
      const action =
        publish === true && !before.publishedAt
          ? 'post.publish'
          : publish === false && before.publishedAt
            ? 'post.unpublish'
            : 'post.update';
      await writeAudit(tx, actorOf(actor), action, 'post', id, { fields: Object.keys(fields) });
      return row;
    }),
  );
}

/** Slugs of published posts for the sitemap, with the last change. */
export const sitemapPosts = (db: Db) =>
  db
    .select({ slug: posts.slug, updatedAt: posts.updatedAt })
    .from(posts)
    .where(published)
    .orderBy(desc(posts.publishedAt));
