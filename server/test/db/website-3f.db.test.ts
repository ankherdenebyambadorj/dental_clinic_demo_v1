import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, settings } from '../../db/schema';
import { FakePlacesProvider } from '../../integrations/places';
import { pageMeta } from '../../features/website/seo';
import { book, linkedPatient, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const places = new FakePlacesProvider({
  rating: 4.8,
  total: 120,
  reviews: [{ author: 'Туршилт Google', stars: 5, text: 'Сайн эмнэлэг', time: '2026-11-01T00:00:00Z' }],
});
const ctx = createTestContext({ places });
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

const audits = async (action: string) => ctx.db.select().from(auditLog).where(eq(auditLog.action, action));

/** Patient 1 rates a finished visit; returns the visit id. */
async function rated(publish: boolean, stars = 5): Promise<string> {
  const appointmentId = await book(ctx, b, localIso('2026-12-14', '10:00'));
  ctx.clock.current = new Date(localIso('2026-12-14', '09:55'));
  await ctx.as('reception').post(`/api/appointments/${appointmentId}/arrive`);
  const visitId = (await ctx.as('doctor').post('/api/visits').send({ appointmentId })).body.visit.id as string;
  ctx.clock.current = new Date(localIso('2026-12-14', '10:40'));
  await ctx.as('doctor').post(`/api/visits/${visitId}/finish`).send({});
  await linkedPatient(ctx, 'p1', b.patient1);
  const res = await ctx.as('p1').post(`/api/me/visits/${visitId}/rating`).send({ stars, comment: 'Маш сайн', publish });
  expect(res.status).toBe(201);
  return visitId;
}

describe('Вэбсайтын тохиргоо: Messenger, байршил, англи хэл', () => {
  it('админ Messenger, координат, англи хэлийг тохируулна; нийтийн мэдээлэлд гарна', async () => {
    const res = await ctx.as('admin').patch('/api/settings').send({
      messengerUrl: 'https://m.me/test.clinic',
      latitude: 47.918873,
      longitude: 106.917701,
      englishEnabled: true,
      clinicNameEn: 'Test Dental Clinic',
    });
    expect(res.status).toBe(200);
    const clinic = await ctx.api.get('/api/public/clinic');
    expect(clinic.body).toMatchObject({
      messengerUrl: 'https://m.me/test.clinic',
      location: { lat: 47.918873, lng: 106.917701 },
      englishEnabled: true,
      nameEn: 'Test Dental Clinic',
    });
  });

  it('m.me биш холбоос, ганц координат, хязгаараас гарсан утга, ресепшнийг татгалзана', async () => {
    const patch = (body: object, token = 'admin') => ctx.as(token).patch('/api/settings').send(body);
    expect((await patch({ messengerUrl: 'https://facebook.com/x' })).status).toBe(400);
    expect((await patch({ latitude: 47.9 })).status).toBe(400);
    expect((await patch({ latitude: 95, longitude: 10 })).status).toBe(400);
    expect((await patch({ englishEnabled: true }, 'reception')).status).toBe(403);
    // Past the 60-second public clinic cache, which the previous test may have filled.
    ctx.clock.current = new Date(localIso('2026-12-14', '08:05'));
    expect((await ctx.api.get('/api/public/clinic')).body).toMatchObject({ location: null, englishEnabled: false });
  });
});

describe('Сэтгэгдэл: зөвшөөрөл ба админы баталгаа', () => {
  it('өвчтөн зөвшөөрсөн, админ баталсан үнэлгээ л вэбсайтад нэргүй гарна', async () => {
    const visitId = await rated(true);
    expect((await ctx.api.get('/api/public/reviews')).body.reviews).toEqual([]);
    const ok = await ctx.as('admin').post(`/api/ratings/${visitId}/approval`).send({ approved: true });
    expect(ok.status).toBe(200);
    expect(await audits('rating.approve')).toHaveLength(1);
    const reviews = (await ctx.api.get('/api/public/reviews')).body.reviews;
    expect(reviews).toEqual([{ stars: 5, comment: 'Маш сайн', month: '2026-12' }]);
    expect(JSON.stringify(reviews)).not.toContain('Туршилт');

    expect((await ctx.as('admin').post(`/api/ratings/${visitId}/approval`).send({ approved: false })).status).toBe(200);
    expect((await ctx.api.get('/api/public/reviews')).body.reviews).toEqual([]);
  });

  it('зөвшөөрөөгүй үнэлгээг батлахгүй; ресепшн батлах эрхгүй', async () => {
    const visitId = await rated(false);
    const res = await ctx.as('admin').post(`/api/ratings/${visitId}/approval`).send({ approved: true });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('no_consent');
    expect((await ctx.as('reception').post(`/api/ratings/${visitId}/approval`).send({ approved: true })).status).toBe(
      403,
    );
  });

  it('Google сэтгэгдэл анхдагчаар унтраалттай; асаавал адаптераас гарна', async () => {
    expect((await ctx.api.get('/api/public/reviews')).body.google).toBeNull();
    await ctx.db.update(settings).set({ googleReviewsEnabled: true });
    const google = (await ctx.api.get('/api/public/reviews')).body.google;
    expect(google).toMatchObject({ rating: 4.8, total: 120 });
    expect(google.reviews[0]).toMatchObject({ author: 'Туршилт Google', stars: 5 });
  });
});

describe('Түгээмэл асуулт', () => {
  it('админ асуулт нэмж, засаж, нууна; нийтэд зөвхөн идэвхтэй нь дарааллаар гарна', async () => {
    const a = await ctx
      .as('admin')
      .post('/api/admin/faqs')
      .send({ question: 'Өвдөх үү?', answer: 'Үгүй.', sortOrder: 2 });
    expect(a.status).toBe(201);
    await ctx
      .as('admin')
      .post('/api/admin/faqs')
      .send({
        question: 'Хэдэн удаа ирэх вэ?',
        answer: 'Эмчилгээнээс шалтгаална.',
        questionEn: 'How many visits?',
        sortOrder: 1,
      });
    const list = (await ctx.api.get('/api/public/faqs')).body.faqs;
    expect(list.map((f: { question: string }) => f.question)).toEqual(['Хэдэн удаа ирэх вэ?', 'Өвдөх үү?']);
    expect(list[0].questionEn).toBe('How many visits?');

    expect((await ctx.as('admin').patch(`/api/admin/faqs/${a.body.faq.id}`).send({ active: false })).status).toBe(200);
    expect((await ctx.api.get('/api/public/faqs')).body.faqs).toHaveLength(1);
    expect(await audits('faq.create')).toHaveLength(2);
    expect(await audits('faq.update')).toHaveLength(1);
  });

  it('хоосон асуулт, ресепшн, эмчийг татгалзана', async () => {
    expect((await ctx.as('admin').post('/api/admin/faqs').send({ question: ' ', answer: 'x' })).status).toBe(400);
    expect((await ctx.as('reception').post('/api/admin/faqs').send({ question: 'a', answer: 'b' })).status).toBe(403);
    expect((await ctx.as('doctor').get('/api/admin/faqs')).status).toBe(403);
  });
});

describe('Урамшуулал', () => {
  it('дуусах өдрөө хүртэл харагдаж, дараагийн өдөр өөрөө нуугдана', async () => {
    const res = await ctx
      .as('admin')
      .post('/api/admin/promotions')
      .send({ title: 'Шүд цайруулах 20%', body: 'Сар дуустал', endsOn: '2026-12-20' });
    expect(res.status).toBe(201);
    ctx.clock.current = new Date(localIso('2026-12-20', '23:30'));
    expect((await ctx.api.get('/api/public/promotions')).body.promotions).toHaveLength(1);
    ctx.clock.current = new Date(localIso('2026-12-21', '00:10'));
    expect((await ctx.api.get('/api/public/promotions')).body.promotions).toEqual([]);
    expect((await ctx.as('admin').get('/api/admin/promotions')).body.promotions[0]).toMatchObject({ expired: true });
  });

  it('өнгөрсөн дуусах өдөр, буруу огноо, ресепшнийг татгалзана', async () => {
    const post = (body: object, token = 'admin') => ctx.as(token).post('/api/admin/promotions').send(body);
    expect((await post({ title: 'x', endsOn: '2026-12-13' })).status).toBe(400);
    expect((await post({ title: 'x', endsOn: '2026-13-01' })).status).toBe(400);
    expect((await post({ title: 'x', endsOn: '2026-12-31' }, 'reception')).status).toBe(403);
  });
});

describe('Блог', () => {
  const article = {
    slug: 'shud-ugaah-zov-arga',
    title: 'Шүд угаах зөв арга',
    excerpt: 'Өдөрт 2 удаа.',
    body: 'Текст.',
  };

  it('ноорог нийтэд харагдахгүй; нийтэлсний дараа өөрийн хуудас, sitemap-д гарна', async () => {
    const created = await ctx.as('admin').post('/api/admin/posts').send(article);
    expect(created.status).toBe(201);
    expect((await ctx.api.get(`/api/public/posts/${article.slug}`)).status).toBe(404);
    expect((await ctx.api.get('/api/public/posts')).body.posts).toEqual([]);

    const id = created.body.post.id as string;
    expect((await ctx.as('admin').patch(`/api/admin/posts/${id}`).send({ publish: true })).status).toBe(200);
    const one = await ctx.api.get(`/api/public/posts/${article.slug}`);
    expect(one.body.post).toMatchObject({ title: article.title, body: 'Текст.' });
    expect((await ctx.api.get('/api/public/posts')).body.posts).toHaveLength(1);
    expect(await audits('post.publish')).toHaveLength(1);

    const map = await ctx.api.get('/sitemap.xml').set('Host', 'clinic.example').set('X-Forwarded-Proto', 'https');
    expect(map.status).toBe(200);
    expect(map.headers['content-type']).toContain('application/xml');
    expect(map.text).toContain('<loc>https://clinic.example/</loc>');
    expect(map.text).toContain('<loc>https://clinic.example/faq</loc>');
    expect(map.text).toContain(`<loc>https://clinic.example/blog/${article.slug}</loc>`);

    const meta = await pageMeta(ctx.db, `/blog/${article.slug}`);
    expect(meta).toMatchObject({ title: `${article.title} · Туршилтын эмнэлэг`, description: 'Өдөрт 2 удаа.' });
    expect((await pageMeta(ctx.db, '/blog/baihgui-niitlel')).title).toBe('Туршилтын эмнэлэг');
  });

  it('давхар slug, буруу slug, ресепшнийг татгалзана', async () => {
    expect((await ctx.as('admin').post('/api/admin/posts').send(article)).status).toBe(201);
    expect((await ctx.as('admin').post('/api/admin/posts').send(article)).status).toBe(409);
    expect(
      (
        await ctx
          .as('admin')
          .post('/api/admin/posts')
          .send({ ...article, slug: 'Буруу Slug' })
      ).status,
    ).toBe(400);
    expect(
      (
        await ctx
          .as('reception')
          .post('/api/admin/posts')
          .send({ ...article, slug: 'oor-niitlel' })
      ).status,
    ).toBe(403);
  });
});
