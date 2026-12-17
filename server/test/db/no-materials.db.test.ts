import { sql } from 'drizzle-orm';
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

describe('Бараа материал системд байхгүй', () => {
  it('материалын хүснэгт өгөгдлийн санд үлдээгүй', async () => {
    const rows = await ctx.db.execute(
      sql`select table_name from information_schema.tables
          where table_schema = 'public' and table_name in ('materials', 'service_materials', 'stock_receipts')`,
    );
    expect(rows.rows).toEqual([]);
  });

  it('материалын API хаяг байхгүй (404)', async () => {
    expect((await ctx.as('admin').get('/api/materials')).status).toBe(404);
    expect((await ctx.as('admin').post('/api/materials').send({ name: 'x', unit: 'ш', minQty: 0 })).status).toBe(404);
  });

  it('үйлчилгээнд материал холбохыг татгалзана, материалгүйгээр хадгална', async () => {
    const refused = await ctx
      .as('admin')
      .patch(`/api/services/${b.filling}`)
      .send({ materials: [{ materialId: b.filling, qty: 1 }] });
    expect(refused.status).toBe(400);
    const ok = await ctx.as('admin').patch(`/api/services/${b.filling}`).send({ price: 55_000 });
    expect(ok.status).toBe(200);
    const list = await ctx.as('admin').get('/api/services');
    expect(list.body.services.find((s: { id: string }) => s.id === b.filling)).not.toHaveProperty('materials');
  });

  it('самбарт барааны үлдэгдэл, эмчийн ачаалал байхгүй, орлого үлдэнэ', async () => {
    const res = await ctx.as('admin').get('/api/reports/dashboard?period=today');
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('lowStock');
    expect(res.body).toHaveProperty('revenue');
    expect(res.body).not.toHaveProperty('doctorLoad');
  });
});
