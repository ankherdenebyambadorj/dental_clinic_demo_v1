import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { invoices } from '../../db/schema';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
  ctx.signIn('pat', { userId: randomUUID(), email: 'pat@example.com', emailVerified: true });
});

async function requestLink() {
  const res = await ctx.as('pat').post('/api/me/patient-link').send({ phone: '99110011', fullName: 'Туршилт Бат' });
  expect(res.status).toBe(201);
  return res.body.account.id as string;
}

describe('Өвчтөний бүртгэл холбох', () => {
  it('утас оруулсны дараа хүлээгдэж, эмнэлгийн мэдээлэл харахгүй', async () => {
    await requestLink();
    expect((await ctx.as('pat').get('/api/me')).body).toMatchObject({ kind: 'patient', status: 'pending' });
    for (const url of ['/api/me/appointments', '/api/me/files', '/api/me/invoices']) {
      expect((await ctx.as('pat').get(url)).body.code).toBe('link_pending');
    }
  });

  it('ресепшн баталгаажуулсны дараа зөвхөн өөрийн мэдээллийг, дотоод тэмдэглэлгүй харна', async () => {
    const accountId = await requestLink();
    await book(ctx, b, localIso('2026-12-15', '10:00'));
    await book(ctx, b, localIso('2026-12-15', '11:00'), { patientId: b.patient2 });
    await ctx.db.insert(invoices).values({ patientId: b.patient1, total: 50_000 });
    await ctx.db.insert(invoices).values({ patientId: b.patient2, total: 70_000 });

    const pending = await ctx.as('reception').get('/api/patient-links?status=pending');
    expect(pending.body.accounts.map((a: { id: string }) => a.id)).toEqual([accountId]);
    const confirm = await ctx
      .as('reception')
      .post(`/api/patient-links/${accountId}/confirm`)
      .send({ patientId: b.patient1 });
    expect(confirm.status).toBe(200);

    const appts = await ctx.as('pat').get('/api/me/appointments');
    expect(appts.status).toBe(200);
    expect(appts.body.appointments).toHaveLength(1);
    const inv = await ctx.as('pat').get('/api/me/invoices');
    expect(inv.body.invoices.map((i: { total: number }) => i.total)).toEqual([50_000]);
    const profile = await ctx.as('pat').get('/api/me');
    expect(JSON.stringify([profile.body, appts.body, inv.body])).not.toMatch(/ДОТООД|internalNote|internal_note/);
  });

  it('эмч холбоос баталгаажуулах эрхгүй', async () => {
    const accountId = await requestLink();
    const res = await ctx.as('doctor').post(`/api/patient-links/${accountId}/confirm`).send({ patientId: b.patient1 });
    expect(res.status).toBe(403);
  });

  it('татгалзсан бүртгэл мэдээлэл харахгүй', async () => {
    const accountId = await requestLink();
    await ctx.as('reception').post(`/api/patient-links/${accountId}/reject`);
    expect((await ctx.as('pat').get('/api/me/appointments')).body.code).toBe('link_pending');
  });

  it('өвчтөн ажилтны хуудсанд хандахгүй', async () => {
    await requestLink();
    const res = await ctx.as('pat').get('/api/patients');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('not_staff');
  });
});
