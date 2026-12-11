import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;
beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-15', '09:00'));
  b = await seedBasics(ctx);
});

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

/** Books, arrives, seats and finishes one filling for patient1 at 10:00; returns the invoice id. */
async function finishedFilling(): Promise<string> {
  const id = await book(ctx, b, localIso('2026-12-15', '10:00'));
  await ctx.as('reception').post(`/api/appointments/${id}/arrive`);
  const seat = await ctx.as('reception').post(`/api/appointments/${id}/seat`).send({});
  const done = await ctx.as('doctor').post(`/api/visits/${seat.body.visit.id}/finish`).send({});
  return done.body.invoice.id as string;
}

describe('Профайл', () => {
  it('ажилтан өөрийн нэр, утсыг засна', async () => {
    const res = await ctx.as('doctor').patch('/api/me/profile').send({ fullName: 'Шинэ нэр', phone: '99001122' });
    expect(res.status).toBe(200);
    const me = await ctx.as('doctor').get('/api/me');
    expect(me.body.staff).toMatchObject({ fullName: 'Шинэ нэр', phone: '99001122' });
  });

  it('профайлаар үүрэг өөрчилж чадахгүй', async () => {
    const res = await ctx.as('doctor').patch('/api/me/profile').send({ role: 'admin' });
    expect(res.status).toBe(400);
  });

  it('эмч өөрийн зургийг солино; өөр ажилтны зургийг солиж чадахгүй', async () => {
    expect((await ctx.as('doctor').post('/api/me/photo').attach('file', PNG, 'me.png')).status).toBe(200);
    const other = await ctx.as('doctor').post(`/api/team/staff/${b.doctor2}/photo`).attach('file', PNG, 'x.png');
    expect(other.status).toBe(403);
    const admin = await ctx.as('admin').post(`/api/team/staff/${b.doctor2}/photo`).attach('file', PNG, 'x.png');
    expect(admin.status).toBe(200);
  });

  it('эмч бусдын мэдээллийг засаж чадахгүй, админ засна', async () => {
    expect((await ctx.as('doctor').patch(`/api/team/staff/${b.doctor2}`).send({ fullName: 'Х' })).status).toBe(403);
    expect((await ctx.as('admin').patch(`/api/team/staff/${b.doctor2}`).send({ phone: '88112233' })).status).toBe(200);
  });

  it('ажилтны жагсаалт и-мэйл, утас агуулахгүй', async () => {
    const res = await ctx.as('reception').get('/api/staff-directory');
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('@example.com');
  });
});

describe('Админы самбар', () => {
  it('орлого, үзлэг, үлдэгдлийг бодит бичлэгээс тооцно', async () => {
    const invoiceId = await finishedFilling();
    await ctx.as('reception').post(`/api/invoices/${invoiceId}/payments`).send({ amount: 20_000, method: 'cash' });
    const res = await ctx.as('admin').get('/api/reports/dashboard?period=today');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ revenue: 20_000, invoiced: 50_000, unpaid: 30_000, done: 1, appointments: 1 });
    expect(res.body.topServices[0]).toMatchObject({ name: 'Ломбо', count: 1 });
    expect(res.body.lowStock.map((m: { id: string }) => m.id)).toContain(b.composite);
  });

  it('ресепшн, эмч самбарыг харж чадахгүй', async () => {
    for (const token of ['reception', 'doctor']) {
      expect((await ctx.as(token).get('/api/reports/dashboard?period=week')).status).toBe(403);
    }
  });

  it('тэмдэглэгээ: ресепшн дуудлагын тоо, админ дуудлагагүй', async () => {
    await book(ctx, b, localIso('2026-12-15', '09:05'));
    const reception = await ctx.as('reception').get('/api/badges');
    expect(reception.body.home).toBe(1);
    const admin = await ctx.as('admin').get('/api/badges');
    expect(admin.status).toBe(200);
  });
});

describe('Төлбөрийн жагсаалт', () => {
  it('төлөөгүй, төлсөн шүүлтүүр ба өвчтөний нэр', async () => {
    const invoiceId = await finishedFilling();
    const unpaid = await ctx.as('reception').get('/api/invoices?status=unpaid');
    expect(unpaid.body.invoices[0]).toMatchObject({ id: invoiceId, patientName: 'Туршилт Бат', balance: 50_000 });
    await ctx.as('reception').post(`/api/invoices/${invoiceId}/payments`).send({ amount: 50_000, method: 'card' });
    expect((await ctx.as('reception').get('/api/invoices?status=unpaid')).body.invoices).toHaveLength(0);
    expect((await ctx.as('reception').get('/api/invoices?status=paid')).body.invoices).toHaveLength(1);
    const detail = await ctx.as('reception').get(`/api/invoices/${invoiceId}`);
    expect(detail.body).toMatchObject({ patientName: 'Туршилт Бат', serviceName: 'Ломбо' });
  });

  it('эмч төлбөрийн жагсаалтыг харахгүй', async () => {
    expect((await ctx.as('doctor').get('/api/invoices')).status).toBe(403);
  });
});

describe('Эмчилгээний төлөвлөгөө', () => {
  it('эмч өөрийн өвчтөнд төлөвлөгөө, алхам нэмж, дуусгана', async () => {
    await book(ctx, b, localIso('2026-12-15', '10:00'));
    const plan = await ctx
      .as('doctor')
      .post('/api/treatment-plans')
      .send({ patientId: b.patient1, title: 'Ломбо 3 шүд' });
    expect(plan.status).toBe(201);
    const step = await ctx
      .as('doctor')
      .post(`/api/treatment-plans/${plan.body.plan.id}/steps`)
      .send({ serviceId: b.filling, tooth: 36 });
    expect(step.body.step).toMatchObject({ price: 50_000, tooth: 36 });
    await ctx.as('doctor').patch(`/api/treatment-steps/${step.body.step.id}`).send({ status: 'done' });
    const list = await ctx.as('doctor').get('/api/treatment-plans?status=active');
    expect(list.body.plans[0].steps[0]).toMatchObject({ status: 'done', serviceName: 'Ломбо' });
    expect((await ctx.as('doctor').post(`/api/treatment-plans/${plan.body.plan.id}/finish`)).status).toBe(200);
  });

  it('ресепшн төлөвлөгөө үүсгэхгүй; эмч бусдын өвчтөнд үүсгэхгүй', async () => {
    await book(ctx, b, localIso('2026-12-15', '10:00'));
    expect(
      (await ctx.as('reception').post('/api/treatment-plans').send({ patientId: b.patient1, title: 'Х' })).status,
    ).toBe(403);
    expect(
      (await ctx.as('doctor2').post('/api/treatment-plans').send({ patientId: b.patient1, title: 'Х' })).status,
    ).toBe(403);
  });

  it('дууссан үзлэгүүд нэхэмжлэхтэйгээ', async () => {
    const invoiceId = await finishedFilling();
    const res = await ctx.as('admin').get('/api/visits');
    expect(res.body.visits[0]).toMatchObject({ invoiceId, total: 50_000, balance: 50_000, serviceName: 'Ломбо' });
    const doctor = await ctx.as('doctor').get('/api/visits');
    expect(doctor.body.visits[0]).toMatchObject({ invoiceId: null, total: null });
  });
});

describe('Суулгах апп', () => {
  it('нэр нь эмнэлгийн нэр', async () => {
    // The manifest moved to the per-area PWA routes from main (/app/manifest.webmanifest).
    const res = await ctx.api.get('/app/manifest.webmanifest');
    expect(JSON.parse(res.text)).toMatchObject({ name: 'Туршилтын эмнэлэг', start_url: '/app' });
  });
});
