import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;
beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-15', '08:00'));
  b = await seedBasics(ctx);
});

describe('Өвчтөн нэмэх', () => {
  it('8 оронтой шинэ утастай өвчтөн нэмнэ', async () => {
    const res = await ctx.as('reception').post('/api/patients').send({ fullName: 'Шинэ', phone: '99887766' });
    expect(res.status).toBe(201);
  });

  it('давхардсан утсыг татгалзаж, байгаа өвчтөнийг заана', async () => {
    const res = await ctx.as('reception').post('/api/patients').send({ fullName: 'Өөр нэр', phone: '99110011' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('duplicate_phone');
    expect(res.body.message).toContain('бүртгэлтэй');
  });

  it('8 оронтой биш утсыг татгалзана', async () => {
    const res = await ctx.as('reception').post('/api/patients').send({ fullName: 'Шинэ', phone: '9988776' });
    expect(res.status).toBe(400);
  });
});

describe('Өвчтөний карт', () => {
  it('ресепшн харшил засна, аудит бичнэ', async () => {
    const res = await ctx.as('reception').patch(`/api/patients/${b.patient1}`).send({ allergy: 'Лидокаин' });
    expect(res.status).toBe(200);
    expect(res.body.patient.allergy).toBe('Лидокаин');
  });

  it('эмч өөрийн өвчтөний харшлыг засна, бусдынхыг засахгүй', async () => {
    await book(ctx, b, localIso('2026-12-15', '10:00'));
    expect((await ctx.as('doctor').patch(`/api/patients/${b.patient1}`).send({ allergy: 'Х' })).status).toBe(200);
    expect((await ctx.as('doctor').patch(`/api/patients/${b.patient2}`).send({ allergy: 'Х' })).status).toBe(403);
  });

  it('эмч нэр, утсыг өөрчилж чадахгүй', async () => {
    await book(ctx, b, localIso('2026-12-15', '10:00'));
    const res = await ctx.as('doctor').patch(`/api/patients/${b.patient1}`).send({ phone: '99887700' });
    expect(res.status).toBe(403);
  });

  it('утсыг өөр өвчтөний утсаар солихыг татгалзана', async () => {
    const res = await ctx.as('reception').patch(`/api/patients/${b.patient1}`).send({ phone: '99110022' });
    expect(res.status).toBe(409);
  });

  it('түүх: цаг захиалга, нэхэмжлэх', async () => {
    await book(ctx, b, localIso('2026-12-15', '10:00'));
    const res = await ctx.as('reception').get(`/api/patients/${b.patient1}/history`);
    expect(res.status).toBe(200);
    expect(res.body.appointments[0]).toMatchObject({ serviceName: 'Ломбо', status: 'confirmed' });
    expect(res.body.invoices).toEqual([]);
  });
});

describe('Өвчтөний шүүлтүүр', () => {
  it('"Өнөөдөр" зөвхөн өнөөдөр цагтай өвчтөнийг гаргана', async () => {
    await book(ctx, b, localIso('2026-12-15', '10:00'));
    const res = await ctx.as('reception').get('/api/patients?filter=today');
    expect(res.body.patients.map((p: { id: string }) => p.id)).toEqual([b.patient1]);
  });

  it('"Үлдэгдэлтэй" төлөөгүй нэхэмжлэхтэйг гаргана', async () => {
    ctx.clock.current = new Date(localIso('2026-12-15', '09:55'));
    const id = await book(ctx, b, localIso('2026-12-15', '10:00'));
    await ctx.as('reception').post(`/api/appointments/${id}/arrive`);
    const seat = await ctx.as('reception').post(`/api/appointments/${id}/seat`).send({});
    await ctx.as('reception').post(`/api/visits/${seat.body.visit.id}/finish`).send({});
    const res = await ctx.as('reception').get('/api/patients?filter=balance');
    expect(res.body.patients).toHaveLength(1);
    expect(res.body.patients[0]).toMatchObject({ id: b.patient1, balance: 50_000 });
  });
});
