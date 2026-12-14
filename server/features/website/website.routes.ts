import { Router, type Request } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { dateField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as content from './content.service';
import { publicReviews, setApproval } from './reviews.service';
import { robotsTxt, sitemapXml } from './seo';

const text = (label: string, max: number, required = false) => {
  const base = z
    .string({ message: `${label} буруу байна.` })
    .trim()
    .max(max, { message: `${label} ${max} тэмдэгтээс хэтрэхгүй.` });
  return required ? base.min(1, { message: `${label} хоосон байж болохгүй.` }) : base.default('');
};

const faqSchema = z
  .object({
    question: text('Асуулт', 300, true),
    answer: text('Хариулт', 2000, true),
    questionEn: text('Англи асуулт', 300),
    answerEn: text('Англи хариулт', 2000),
    sortOrder: z.number().int({ message: 'Дарааллыг бүхэл тоогоор оруулна уу.' }).min(0).max(1000).default(0),
  })
  .strict();
const promotionSchema = z
  .object({
    title: text('Гарчиг', 120, true),
    body: text('Тайлбар', 1000),
    titleEn: text('Англи гарчиг', 120),
    bodyEn: text('Англи тайлбар', 1000),
    endsOn: dateField,
  })
  .strict();
const postSchema = z
  .object({
    slug: z
      .string({ message: 'Хаягаа (slug) бичнэ үү.' })
      .trim()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { message: 'Хаяг (slug) зөвхөн латин жижиг үсэг, тоо, зураастай байна.' })
      .min(3, { message: 'Хаяг (slug) 3-80 тэмдэгт байна.' })
      .max(80, { message: 'Хаяг (slug) 3-80 тэмдэгт байна.' }),
    title: text('Гарчиг', 160, true),
    excerpt: text('Товч агуулга', 300),
    body: text('Нийтлэл', 20000, true),
    titleEn: text('Англи гарчиг', 160),
    excerptEn: text('Англи товч агуулга', 300),
    bodyEn: text('Англи нийтлэл', 20000),
    publish: z.boolean({ message: 'Нийтлэх эсэхээ сонгоно уу.' }).default(false),
  })
  .strict();
const active = { active: z.boolean({ message: 'Харуулах эсэхээ сонгоно уу.' }) };
// Partial updates: only the fields sent change (no defaults filled in).
const faqPatch = z
  .object({ ...faqSchema.shape, ...active })
  .partial()
  .strict();
const promotionPatch = z
  .object({ ...promotionSchema.shape, ...active })
  .partial()
  .strict();
const postPatch = postSchema.partial().strict();
const stripDefaults = <T extends object>(input: T, body: unknown): Partial<T> =>
  Object.fromEntries(
    Object.entries(input).filter(([k]) => typeof body === 'object' && body !== null && k in body),
  ) as Partial<T>;

/** The clinic's own origin (each clinic runs on its own domain). */
const originOf = (req: Request) => `${req.protocol}://${req.get('host') ?? 'localhost'}`;

/** Step 3F: website content. Admin edits under /admin; the website reads /public. */
export function websiteRoutes(deps: AppDeps): Router {
  const r = Router();
  const admin = requireStaff('settings.manage');
  const now = () => deps.clock.now();

  // ---- public ----
  r.get(
    '/public/faqs',
    handle(async (_q, res) => void res.json({ faqs: await content.publicFaqs(deps.db) })),
  );
  r.get(
    '/public/promotions',
    handle(async (_q, res) => void res.json({ promotions: await content.publicPromotions(deps.db, now()) })),
  );
  r.get(
    '/public/posts',
    handle(async (_q, res) => void res.json({ posts: await content.publicPosts(deps.db) })),
  );
  r.get(
    '/public/posts/:slug',
    handle(async (req, res) => {
      const post = await content.publicPost(deps.db, String(req.params.slug));
      if (!post) return void res.status(404).json({ code: 'not_found', message: 'Нийтлэл олдсонгүй.' });
      res.json({ post });
    }),
  );
  r.get(
    '/public/reviews',
    handle(async (_q, res) => void res.json(await publicReviews(deps.db, deps.places))),
  );

  // ---- admin ----
  r.get(
    '/admin/faqs',
    admin,
    handle(async (_q, res) => void res.json({ faqs: await content.listFaqs(deps.db) })),
  );
  r.post(
    '/admin/faqs',
    admin,
    handle(async (req, res) => {
      const faq = await content.createFaq(deps.db, currentStaff(req), parseInput(faqSchema, req.body), now());
      res.status(201).json({ faq });
    }),
  );
  r.patch(
    '/admin/faqs/:id',
    admin,
    handle(async (req, res) => {
      const input = stripDefaults(parseInput(faqPatch, req.body), req.body);
      res.json({ faq: await content.updateFaq(deps.db, currentStaff(req), paramId(req), input, now()) });
    }),
  );

  r.get(
    '/admin/promotions',
    admin,
    handle(async (_q, res) => void res.json({ promotions: await content.listPromotions(deps.db, now()) })),
  );
  r.post(
    '/admin/promotions',
    admin,
    handle(async (req, res) => {
      const input = parseInput(promotionSchema, req.body);
      res.status(201).json({ promotion: await content.createPromotion(deps.db, currentStaff(req), input, now()) });
    }),
  );
  r.patch(
    '/admin/promotions/:id',
    admin,
    handle(async (req, res) => {
      const input = stripDefaults(parseInput(promotionPatch, req.body), req.body);
      res.json({ promotion: await content.updatePromotion(deps.db, currentStaff(req), paramId(req), input, now()) });
    }),
  );

  r.get(
    '/admin/posts',
    admin,
    handle(async (_q, res) => void res.json({ posts: await content.listPosts(deps.db) })),
  );
  r.post(
    '/admin/posts',
    admin,
    handle(async (req, res) => {
      const input = parseInput(postSchema, req.body);
      res.status(201).json({ post: await content.createPost(deps.db, currentStaff(req), input, now()) });
    }),
  );
  r.patch(
    '/admin/posts/:id',
    admin,
    handle(async (req, res) => {
      const input = stripDefaults(parseInput(postPatch, req.body), req.body);
      res.json({ post: await content.updatePost(deps.db, currentStaff(req), paramId(req), input, now()) });
    }),
  );

  r.post(
    '/ratings/:id/approval',
    admin,
    handle(async (req, res) => {
      const { approved } = parseInput(
        z.object({ approved: z.boolean({ message: 'Батлах эсэхээ сонгоно уу.' }) }),
        req.body,
      );
      res.json({ rating: await setApproval(deps.db, currentStaff(req), paramId(req), approved, now()) });
    }),
  );
  return r;
}

/** /sitemap.xml and /robots.txt at the site root, with the request's own origin. */
export function seoRoutes(deps: AppDeps): Router {
  const r = Router();
  r.get('/sitemap.xml', async (req, res, next) => {
    try {
      res
        .type('application/xml')
        .set('Cache-Control', 'public, max-age=3600')
        .send(await sitemapXml(deps.db, originOf(req)));
    } catch (err) {
      next(err);
    }
  });
  r.get('/robots.txt', (req, res) => {
    res
      .type('text/plain')
      .set('Cache-Control', 'public, max-age=3600')
      .send(robotsTxt(originOf(req)));
  });
  return r;
}
