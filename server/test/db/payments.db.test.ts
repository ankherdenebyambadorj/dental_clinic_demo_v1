import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { invoices, payments, refunds } from '../../db/schema';
import { seedBasics, type Basics } from '../fixtures';
import { createTestContext, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;
let invoiceId: string;

beforeEach(async () => {
  await resetDb(ctx.db);
  b = await seedBasics(ctx);
  const [inv] = await ctx.db.insert(invoices).values({ patientId: b.patient1, total: 150_000 }).returning();
  invoiceId = inv.id;
});

const pay = (body: object, token = 'reception') => ctx.as(token).post(`/api/invoices/${invoiceId}/payments`).send(body);
const refund = (body: object, token = 'admin') => ctx.as(token).post(`/api/invoices/${invoiceId}/refunds`).send(body);

describe('Төлбөр (дүрэм 3)', () => {
  it('ресепшн үлдэгдэл хүртэлх бүхэл дүнг Бэлэн/Карт/Данс-аар авна', async () => {
    expect((await pay({ amount: 100_000, method: 'cash' })).status).toBe(201);
    const res = await pay({ amount: 50_000, method: 'Данс' });
    expect(res.status).toBe(201);
    expect(res.body.balance).toBe(0);
  });

  it('үлдэгдлээс их, 0, бутархай дүнг татгалзана', async () => {
    expect((await pay({ amount: 150_001, method: 'cash' })).status).toBe(400);
    expect((await pay({ amount: 0, method: 'cash' })).status).toBe(400);
    expect((await pay({ amount: 10.5, method: 'cash' })).status).toBe(400);
    const res = await pay({ amount: 1000, method: 'QPay' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Бэлэн/);
  });

  it('эмч төлбөр авах эрхгүй', async () => {
    expect((await pay({ amount: 1000, method: 'cash' }, 'doctor')).status).toBe(403);
  });
});

describe('Буцаалт (дүрэм 3)', () => {
  beforeEach(async () => {
    await pay({ amount: 100_000, method: 'card' });
  });

  it('админ шалтгаантай, төлсөн дүнгээс ихгүй буцаана', async () => {
    const res = await refund({ amount: 60_000, reason: 'Эмчилгээ хийгдээгүй' });
    expect(res.status).toBe(201);
    expect((await refund({ amount: 40_000, reason: 'Үлдсэн' })).status).toBe(201);
  });

  it('төлсөн минус буцаасан дүнгээс их буцаалтыг татгалзана', async () => {
    await refund({ amount: 60_000, reason: 'Хэсэгчлэн' });
    const res = await refund({ amount: 40_001, reason: 'Хэтэрсэн' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('invalid_amount');
  });

  it('шалтгаангүй буцаалтыг татгалзана', async () => {
    expect((await refund({ amount: 1000, reason: '  ' })).status).toBe(400);
  });

  it('ресепшн буцаалт хийх эрхгүй', async () => {
    const res = await refund({ amount: 1000, reason: 'x' }, 'reception');
    expect(res.status).toBe(403);
  });

  it('буцаалтын дараа үлдэгдэл нэмэгдэж, юу ч устахгүй', async () => {
    await refund({ amount: 20_000, reason: 'Хөнгөлөлт' });
    const res = await ctx.as('reception').get(`/api/invoices/${invoiceId}`);
    expect(res.body).toMatchObject({ paid: 100_000, refunded: 20_000, balance: 70_000 });
    expect(await ctx.db.select().from(payments)).toHaveLength(1);
    expect(await ctx.db.select().from(refunds)).toHaveLength(1);
    expect((await ctx.api.delete(`/api/invoices/${invoiceId}`).set('Authorization', 'Bearer admin')).status).toBe(404);
  });
});
