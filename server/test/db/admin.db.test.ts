import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { seedBasics, type Basics } from '../fixtures';
import { createTestContext, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  b = await seedBasics(ctx);
});

describe('Админы эрх: үнэ, нөөц, тайлан, тохиргоо', () => {
  it('админ үнэ өөрчилнө, ресепшн ба эмч чадахгүй', async () => {
    expect((await ctx.as('admin').patch(`/api/services/${b.filling}`).send({ price: 60_000 })).status).toBe(200);
    expect((await ctx.as('reception').patch(`/api/services/${b.filling}`).send({ price: 1 })).status).toBe(403);
    expect((await ctx.as('doctor').patch(`/api/services/${b.filling}`).send({ price: 1 })).status).toBe(403);
  });

  it('админ нөөц засна, ресепшн чадахгүй', async () => {
    expect((await ctx.as('admin').patch(`/api/materials/${b.gloves}`).send({ qty: 50 })).status).toBe(200);
    expect((await ctx.as('reception').patch(`/api/materials/${b.gloves}`).send({ qty: 50 })).status).toBe(403);
    expect((await ctx.as('admin').patch(`/api/materials/${b.gloves}`).send({ qty: -1 })).status).toBe(400);
  });

  it('тайланг зөвхөн админ харна', async () => {
    expect((await ctx.as('admin').get('/api/reports/summary?from=2026-12-01&to=2026-12-31')).status).toBe(200);
    expect((await ctx.as('reception').get('/api/reports/summary?from=2026-12-01&to=2026-12-31')).status).toBe(403);
  });

  it('тохиргоог зөвхөн админ харна; утас 8 оронтой, сайт https', async () => {
    expect((await ctx.as('doctor').get('/api/settings')).status).toBe(403);
    expect((await ctx.as('admin').patch('/api/settings').send({ clinicPhone: '1234' })).status).toBe(400);
    expect((await ctx.as('admin').patch('/api/settings').send({ clinicSiteUrl: 'http://x.mn' })).status).toBe(400);
    const ok = await ctx.as('admin').patch('/api/settings').send({ clinicName: 'Шинэ', clinicSiteUrl: 'https://x.mn' });
    expect(ok.status).toBe(200);
  });

  it('эмчийн амралтын өдрийг админ тэмдэглэнэ', async () => {
    const res = await ctx.as('admin').put(`/api/team/doctors/${b.doctor}/schedule/2026-12-15`).send({ isDayOff: true });
    expect(res.status).toBe(200);
    expect(
      (await ctx.as('reception').put(`/api/team/doctors/${b.doctor}/schedule/2026-12-15`).send({ isDayOff: true }))
        .status,
    ).toBe(403);
  });

  it('ресепшн өрөөг цэвэрлэсэн гэж тэмдэглэнэ, эмч чадахгүй', async () => {
    expect((await ctx.as('reception').post(`/api/rooms/${b.room1}/ready`)).status).toBe(200);
    expect((await ctx.as('doctor').post(`/api/rooms/${b.room1}/ready`)).status).toBe(403);
  });
});
