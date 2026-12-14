import sharp from 'sharp';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, files } from '../../db/schema';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  // Monday morning, before opening.
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#88aacc' } })
    .png()
    .toBuffer();

describe('Вэбсайт: эмч бүрийн хамгийн ойрын сул цаг', () => {
  it('эмч бүрийн хамгийн ойрын сул цагийг өгнө, захиалгатай цагийг алгасна', async () => {
    await book(ctx, b, localIso('2026-12-14', '09:00'));
    const res = await ctx.api.get('/api/public/doctor-nearest');
    expect(res.status).toBe(200);
    const byDoctor = new Map(
      res.body.items.map((i: { doctorId: string; startsAt: string }) => [i.doctorId, i.startsAt]),
    );
    expect(byDoctor.get(b.doctor2)).toBe(localIso('2026-12-14', '09:00'));
    // The filling takes 09:00-09:30, so the shortest service fits at 09:30 at the earliest.
    expect(byDoctor.get(b.doctor)).toBe(localIso('2026-12-14', '09:30'));
  });
});

describe('/book: "Хамгийн ойрын сул цаг"', () => {
  it('сонгосон үйлчилгээ, эмчийн хамгийн ойрын сул цагийг өгнө', async () => {
    await book(ctx, b, localIso('2026-12-14', '09:00'));
    const res = await ctx.api.get(
      `/api/public/nearest-slot?branchId=${b.branchId}&serviceId=${b.filling}&doctorId=${b.doctor}`,
    );
    expect(res.status).toBe(200);
    expect(res.body.slot).toEqual({ date: '2026-12-14', startsAt: localIso('2026-12-14', '09:30'), time: '09:30' });
  });

  it('буруу үйлчилгээг татгалзана', async () => {
    const res = await ctx.api.get(
      `/api/public/nearest-slot?branchId=${b.branchId}&serviceId=00000000-0000-4000-8000-000000000000`,
    );
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('invalid_service');
  });
});

describe('Галерей ба аппын зураг', () => {
  it('админ зураг оруулахад багасгаж, жижиг хувилбар үүсгэн вэбсайтад харуулна', async () => {
    const res = await ctx
      .as('admin')
      .post('/api/admin/site-images?kind=gallery')
      .field('caption', 'Хүлээлгийн өрөө')
      .attach('file', await picture(3200, 1600), 'big.png');
    expect(res.status).toBe(201);
    expect(res.body.image).toMatchObject({ width: 1600, height: 800, caption: 'Хүлээлгийн өрөө' });
    const stored = ctx.storage.objects.get(`branding/${res.body.image.path}`);
    expect(stored?.contentType).toBe('image/webp');
    const thumb = await sharp(ctx.storage.objects.get(`branding/${res.body.image.thumbPath}`)?.data).metadata();
    expect(thumb.width).toBe(600);

    const media = await ctx.api.get('/api/public/site-media');
    expect(media.body.gallery).toHaveLength(1);
    expect(media.body.gallery[0].url).toContain('/branding/');
    expect(media.body.app).toHaveLength(0);

    const removed = await ctx.as('admin').post(`/api/admin/site-images/${res.body.image.id}/remove`).send({});
    expect(removed.status).toBe(200);
    expect((await ctx.api.get('/api/public/site-media')).body.gallery).toHaveLength(0);
  });

  it('ресепшн зураг оруулахыг, зураг бус файлыг татгалзана', async () => {
    const pic = await picture(400, 300);
    const refused = await ctx.as('reception').post('/api/admin/site-images?kind=app').attach('file', pic, 'a.png');
    expect(refused.status).toBe(403);
    const notImage = await ctx
      .as('admin')
      .post('/api/admin/site-images?kind=app')
      .attach('file', Buffer.from('hello'), 'a.png');
    expect(notImage.status).toBe(400);
  });
});

async function beforeAfter(patientId = b.patient1) {
  const ids: string[] = [];
  for (const kind of ['before', 'after'] as const) {
    const up = await ctx
      .as('admin')
      .post(`/api/patients/${patientId}/files`)
      .attach('file', await picture(800, 600), `${kind}.png`);
    expect(up.status).toBe(201);
    expect((await ctx.as('admin').patch(`/api/files/${up.body.file.id}/kind`).send({ kind })).status).toBe(200);
    ids.push(up.body.file.id);
  }
  return { beforeFileId: ids[0], afterFileId: ids[1] };
}

describe('Үр дүн: өвчтөний зөвшөөрөлтэй үед л вэбсайтад', () => {
  it('зөвшөөрөлгүй өвчтөний зургийг нийтлэхийг татгалзана', async () => {
    const pair = await beforeAfter();
    const res = await ctx
      .as('admin')
      .post('/api/admin/site-results')
      .send({ ...pair, title: 'Ломбо' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('no_photo_consent');
  });

  it('зөвшөөрөл бүртгэсний дараа админ нийтэлж, зөвшөөрөл цуцлахад нуугдана', async () => {
    const pair = await beforeAfter();
    const consent = await ctx.as('reception').post(`/api/patients/${b.patient1}/photo-consent`).send({});
    expect(consent.status).toBe(201);
    const res = await ctx
      .as('admin')
      .post('/api/admin/site-results')
      .send({ ...pair, title: 'Шүд цайруулалт' });
    expect(res.status).toBe(201);
    const media = await ctx.api.get('/api/public/site-media');
    expect(media.body.results).toHaveLength(1);
    expect(media.body.results[0]).toMatchObject({ title: 'Шүд цайруулалт' });
    expect(JSON.stringify(media.body)).not.toContain('Туршилт');
    const audit = await ctx.db.select().from(auditLog);
    expect(audit.some((a) => a.action === 'site_result.publish')).toBe(true);

    const withdraw = await ctx.as('reception').post(`/api/patients/${b.patient1}/photo-consent/withdraw`).send({});
    expect(withdraw.status).toBe(200);
    expect((await ctx.api.get('/api/public/site-media')).body.results).toHaveLength(0);
  });

  it('ресепшн нийтлэхийг, өөр өвчтөний зургийг хослуулахыг татгалзана', async () => {
    const one = await beforeAfter(b.patient1);
    const two = await beforeAfter(b.patient2);
    await ctx.as('reception').post(`/api/patients/${b.patient1}/photo-consent`).send({});
    await ctx.as('reception').post(`/api/patients/${b.patient2}/photo-consent`).send({});
    const byReception = await ctx
      .as('reception')
      .post('/api/admin/site-results')
      .send({ ...one, title: 'Ломбо' });
    expect(byReception.status).toBe(403);
    const mixed = await ctx
      .as('admin')
      .post('/api/admin/site-results')
      .send({ beforeFileId: one.beforeFileId, afterFileId: two.afterFileId, title: 'Ломбо' });
    expect(mixed.status).toBe(400);
    const wrongKind = await ctx
      .as('admin')
      .post('/api/admin/site-results')
      .send({ beforeFileId: one.afterFileId, afterFileId: one.beforeFileId, title: 'Ломбо' });
    expect(wrongKind.status).toBe(400);
  });

  it('нийтэлсэн үр дүнг шалтгаантай нууна', async () => {
    const pair = await beforeAfter();
    await ctx.as('reception').post(`/api/patients/${b.patient1}/photo-consent`).send({});
    const res = await ctx
      .as('admin')
      .post('/api/admin/site-results')
      .send({ ...pair, title: 'Ломбо' });
    const noReason = await ctx.as('admin').post(`/api/admin/site-results/${res.body.result.id}/remove`).send({});
    expect(noReason.status).toBe(400);
    const ok = await ctx
      .as('admin')
      .post(`/api/admin/site-results/${res.body.result.id}/remove`)
      .send({ reason: 'Өвчтөн хүссэн' });
    expect(ok.status).toBe(200);
    expect((await ctx.api.get('/api/public/site-media')).body.results).toHaveLength(0);
    // The original photos stay private and untouched.
    expect(await ctx.db.select().from(files)).toHaveLength(2);
  });
});
