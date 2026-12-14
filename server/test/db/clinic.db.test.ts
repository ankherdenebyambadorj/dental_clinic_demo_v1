import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { seedBasics } from '../fixtures';
import { createTestContext, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(ctx.clock.current.getTime() + 3_600_000); // skip any earlier cache
});

describe('Эмнэлгийн мэдээлэл GET /api/public/clinic', () => {
  it('нэвтрэлгүйгээр зөвхөн нийтийн талбаруудыг буцаана', async () => {
    await seedBasics(ctx);
    await ctx.db.execute(
      sql`update settings set clinic_address = 'Туршилтын хаяг', clinic_site_url = 'https://example.mn', clinic_logo = 'logo.png'`,
    );
    const res = await ctx.api.get('/api/public/clinic');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('max-age=60');
    expect(Object.keys(res.body).sort()).toEqual([
      'address',
      'addressEn',
      'branches',
      'englishEnabled',
      'facebookUrl',
      'hours',
      'instagramUrl',
      'location',
      'logoUrl',
      'messengerUrl',
      'name',
      'nameEn',
      'phone',
      'siteUrl',
    ]);
    expect(res.body).toMatchObject({
      name: 'Туршилтын эмнэлэг',
      phone: '77001122',
      siteUrl: 'https://example.mn',
      logoUrl: '/fake-storage/branding/logo.png',
    });
    expect(Object.keys(res.body.branches[0]).sort()).toEqual(['address', 'hours', 'name', 'phone']);
  });

  it('нэр хоосон бол "Эмнэлэг", утас хоосон бол null', async () => {
    await ctx.db.execute(sql`update settings set clinic_name = '', clinic_phone = ''`);
    const res = await ctx.api.get('/api/public/clinic');
    expect(res.body.name).toBe('Эмнэлэг');
    expect(res.body.phone).toBeNull();
    expect(res.body.logoUrl).toBeNull();
  });

  it('60 секунд кэшлэнэ', async () => {
    await ctx.api.get('/api/public/clinic');
    await ctx.db.execute(sql`update settings set clinic_name = 'Шинэ нэр'`);
    expect((await ctx.api.get('/api/public/clinic')).body.name).toBe('Туршилтын эмнэлэг');
    ctx.clock.current = new Date(ctx.clock.current.getTime() + 61_000);
    expect((await ctx.api.get('/api/public/clinic')).body.name).toBe('Шинэ нэр');
  });
});
