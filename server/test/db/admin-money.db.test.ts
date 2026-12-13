import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { appointments, auditLog, invoices, payments, refunds, staff, visits } from '../../db/schema';
import { seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '12:00'));
  b = await seedBasics(ctx);
});

/** A second admin (token admin2) for the two-admin refund rule. */
async function secondAdmin(): Promise<string> {
  const authUserId = randomUUID();
  const [row] = await ctx.db
    .insert(staff)
    .values({ authUserId, email: 'admin2@example.com', role: 'admin', fullName: 'Туршилт admin2' })
    .returning();
  ctx.signIn('admin2', { userId: authUserId, email: 'admin2@example.com', emailVerified: true });
  return row.id;
}

/** A finished visit by `doctorId` at `date` `hour`, its invoice and a payment made at the visit time. */
async function paidVisit(doctorId: string, date: string, amount: number, hour = '10:00') {
  const startsAt = new Date(localIso(date, hour));
  const [a] = await ctx.db
    .insert(appointments)
    .values({
      branchId: b.branchId,
      roomId: b.room1,
      doctorId,
      patientId: b.patient1,
      serviceId: b.filling,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 30 * 60_000),
      status: 'done',
      source: 'staff',
    })
    .returning();
  const [v] = await ctx.db
    .insert(visits)
    .values({ appointmentId: a.id, patientId: b.patient1, doctorId, status: 'done' })
    .returning();
  const [inv] = await ctx.db
    .insert(invoices)
    .values({ patientId: b.patient1, visitId: v.id, total: amount, createdAt: startsAt })
    .returning();
  await ctx.db
    .insert(payments)
    .values({ invoiceId: inv.id, amount, method: 'cash', receivedBy: b.reception, createdAt: startsAt });
  return inv.id;
}

describe('Хянах самбар: өмнөх үетэй харьцуулалт, эмчийн орлого', () => {
  it('өнөөдрийг өчигдөртэй харьцуулж %-ийг, эмч тус бүрийн орлогыг гаргана', async () => {
    await paidVisit(b.doctor, '2026-12-13', 100_000);
    await paidVisit(b.doctor, '2026-12-14', 120_000);
    await paidVisit(b.doctor2, '2026-12-14', 30_000, '11:00');
    const res = await ctx.as('admin').get('/api/reports/dashboard?period=today');
    expect(res.status).toBe(200);
    expect(res.body.previous).toMatchObject({ revenue: 100_000, visits: 1 });
    expect(res.body.change).toEqual({ revenue: 50, visits: 100 });
    expect(res.body.revenueByDoctor).toEqual([
      expect.objectContaining({ id: b.doctor, revenue: 120_000 }),
      expect.objectContaining({ id: b.doctor2, revenue: 30_000 }),
    ]);
  });

  it('өмнөх үед 0 бол хувь гаргахгүй (null); ресепшн самбарыг харахгүй', async () => {
    await paidVisit(b.doctor, '2026-12-14', 50_000);
    const res = await ctx.as('admin').get('/api/reports/dashboard?period=week');
    expect(res.body.change.revenue).toBeNull();
    expect((await ctx.as('reception').get('/api/reports/dashboard?period=week')).status).toBe(403);
  });
});

describe('Цуцлалтын шалтгаан: сарын тойм', () => {
  it('сарын цуцлалтыг шалтгаан, хэн цуцалснаар бүлэглэнэ', async () => {
    const base = {
      branchId: b.branchId,
      roomId: b.room1,
      doctorId: b.doctor,
      serviceId: b.filling,
      status: 'cancelled' as const,
      source: 'staff' as const,
    };
    const at = (d: string, h: string) => new Date(localIso(d, h));
    await ctx.db.insert(appointments).values([
      {
        ...base,
        patientId: b.patient1,
        startsAt: at('2026-12-02', '10:00'),
        endsAt: at('2026-12-02', '10:30'),
        cancelReason: 'Өвдсөн',
        cancelledBy: 'patient',
      },
      {
        ...base,
        patientId: b.patient2,
        startsAt: at('2026-12-03', '10:00'),
        endsAt: at('2026-12-03', '10:30'),
        cancelReason: ' өвдсөн ',
        cancelledBy: 'patient',
        lateCancel: true,
      },
      {
        ...base,
        patientId: b.patient1,
        startsAt: at('2026-12-04', '10:00'),
        endsAt: at('2026-12-04', '10:30'),
        cancelReason: 'Ирээгүй',
        cancelledBy: 'staff',
        noShow: true,
      },
      {
        ...base,
        patientId: b.patient1,
        startsAt: at('2026-11-30', '10:00'),
        endsAt: at('2026-11-30', '10:30'),
        cancelReason: 'Өвдсөн',
        cancelledBy: 'patient',
      },
    ]);
    const res = await ctx.as('admin').get('/api/reports/cancellations?month=2026-12');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 3, lateCancels: 1, noShows: 1, byWho: { patient: 2, staff: 1 } });
    expect(res.body.reasons[0]).toEqual({ reason: 'Өвдсөн', count: 2 });
  });

  it('ресепшн, эмч цуцлалтын тоймыг харахгүй; буруу сар татгалзана', async () => {
    expect((await ctx.as('reception').get('/api/reports/cancellations?month=2026-12')).status).toBe(403);
    expect((await ctx.as('admin').get('/api/reports/cancellations?month=2026-13')).status).toBe(400);
  });
});

describe('Үнийн түүх ба багц', () => {
  it('үнэ солиход хэн, хэзээ, хуучин, шинэ үнийг хадгална', async () => {
    await ctx.as('admin').patch(`/api/services/${b.filling}`).send({ price: 60_000 });
    await ctx.as('admin').patch(`/api/services/${b.filling}`).send({ minutes: 45 });
    const res = await ctx.as('admin').get(`/api/services/${b.filling}/price-history`);
    expect(res.status).toBe(200);
    expect(res.body.history).toEqual([
      expect.objectContaining({ oldPrice: 50_000, newPrice: 60_000, changedByName: 'Туршилт admin' }),
    ]);
    expect((await ctx.as('doctor').get(`/api/services/${b.filling}/price-history`)).status).toBe(403);
  });

  it('админ хоёр ба түүнээс дээш үйлчилгээтэй багц үүсгэнэ; нэг үйлчилгээтэйг татгалзана', async () => {
    const ok = await ctx
      .as('admin')
      .post('/api/bundles')
      .send({ name: 'Цэвэрлэгээ + үзлэг', price: 40_000, serviceIds: [b.filling, b.consult] });
    expect(ok.status).toBe(201);
    const one = await ctx
      .as('admin')
      .post('/api/bundles')
      .send({ name: 'Ганц', price: 1, serviceIds: [b.filling] });
    expect(one.status).toBe(400);
    const reception = await ctx
      .as('reception')
      .post('/api/bundles')
      .send({ name: 'X', price: 1, serviceIds: [b.filling, b.consult] });
    expect(reception.status).toBe(403);
    const list = await ctx.as('reception').get('/api/bundles');
    expect(list.body.bundles[0]).toMatchObject({ name: 'Цэвэрлэгээ + үзлэг', price: 40_000, servicesTotal: 50_000 });
  });

  it('ресепшн багцаар нэг үнээр нэхэмжилнэ; унтраасан багцыг татгалзана', async () => {
    const bundle = await ctx
      .as('admin')
      .post('/api/bundles')
      .send({ name: 'Багц', price: 40_000, serviceIds: [b.filling, b.consult] });
    const id = bundle.body.bundle.id;
    const res = await ctx.as('reception').post('/api/invoices/bundle').send({ patientId: b.patient1, bundleId: id });
    expect(res.status).toBe(201);
    expect(res.body.invoice.total).toBe(40_000);
    await ctx.as('admin').patch(`/api/bundles/${id}`).send({ active: false });
    const off = await ctx.as('reception').post('/api/invoices/bundle').send({ patientId: b.patient1, bundleId: id });
    expect(off.status).toBe(400);
    expect(
      (await ctx.as('doctor').post('/api/invoices/bundle').send({ patientId: b.patient1, bundleId: id })).status,
    ).toBe(403);
  });
});

describe('Материалын нийлүүлэгч, нэгжийн өртөг, ашиг', () => {
  it('үйлчилгээ бүрийн материалын өртөг ба ашгийг тооцно', async () => {
    await ctx.as('admin').patch(`/api/materials/${b.gloves}`).send({ unitCost: 500, supplier: 'Туршилт ХХК' });
    await ctx.as('admin').patch(`/api/materials/${b.composite}`).send({ unitCost: 4_000 });
    const res = await ctx.as('admin').get('/api/services');
    const filling = res.body.services.find((s: { id: string }) => s.id === b.filling);
    // 2 × 500 + 3 × 4,000 = 13,000; 50,000 − 13,000 = 37,000.
    expect(filling).toMatchObject({ materialCost: 13_000, margin: 37_000 });
    const materials = await ctx.as('admin').get('/api/materials');
    expect(materials.body.materials.find((m: { id: string }) => m.id === b.gloves).supplier).toBe('Туршилт ХХК');
  });

  it('өртөг, ашгийг зөвхөн админ харна; эмч, ресепшнд нуугдана', async () => {
    await ctx.as('admin').patch(`/api/materials/${b.gloves}`).send({ unitCost: 500 });
    for (const role of ['doctor', 'reception']) {
      const res = await ctx.as(role).get('/api/services');
      expect(res.status).toBe(200);
      const filling = res.body.services.find((s: { id: string }) => s.id === b.filling);
      expect(filling).not.toHaveProperty('materialCost');
      expect(filling).not.toHaveProperty('margin');
      const materials = await ctx.as(role).get('/api/materials');
      expect(materials.status).toBe(200);
      expect(materials.body.materials[0]).not.toHaveProperty('unitCost');
      expect(materials.body.materials[0]).not.toHaveProperty('supplier');
    }
  });

  it('сөрөг өртгийг татгалзана; ресепшн өртөг солихгүй', async () => {
    expect((await ctx.as('admin').patch(`/api/materials/${b.gloves}`).send({ unitCost: -1 })).status).toBe(400);
    expect((await ctx.as('reception').patch(`/api/materials/${b.gloves}`).send({ unitCost: 1 })).status).toBe(403);
  });
});

describe('Буцаалтыг хоёр дахь админ батлах (заавал биш)', () => {
  let invoiceId: string;
  beforeEach(async () => {
    invoiceId = await paidVisit(b.doctor, '2026-12-14', 200_000);
  });
  const refund = (amount: number, token = 'admin') =>
    ctx.as(token).post(`/api/invoices/${invoiceId}/refunds`).send({ amount, reason: 'Эмчилгээ хийгдээгүй' });

  it('дүрэм унтраалттай бол (анхдагч) буцаалт шууд хийгдэнэ', async () => {
    expect((await refund(150_000)).status).toBe(201);
  });

  it('асаалттай бол босгоос дээш буцаалт хүсэлт болж, өөр админ батлахад хийгдэнэ', async () => {
    await secondAdmin();
    await ctx
      .as('admin')
      .patch('/api/settings')
      .send({ refundApprovalEnabled: true, refundApprovalThreshold: 100_000 });
    expect((await refund(50_000)).status).toBe(201);
    const big = await refund(120_000);
    expect(big.status).toBe(202);
    expect(await ctx.db.select().from(refunds)).toHaveLength(1);
    const id = big.body.request.id;
    const same = await ctx.as('admin').post(`/api/refund-requests/${id}/approve`);
    expect(same.status).toBe(403);
    expect(same.body.code).toBe('same_admin');
    const ok = await ctx.as('admin2').post(`/api/refund-requests/${id}/approve`);
    expect(ok.status).toBe(200);
    expect(await ctx.db.select().from(refunds)).toHaveLength(2);
    expect((await ctx.as('admin2').post(`/api/refund-requests/${id}/approve`)).status).toBe(409);
    const actions = (await ctx.db.select().from(auditLog)).map((a) => a.action);
    expect(actions).toEqual(
      expect.arrayContaining(['refund_request.create', 'refund_request.approve', 'refund.create']),
    );
  });

  it('татгалзсан хүсэлтээр буцаалт хийгдэхгүй; ресепшн батлах эрхгүй', async () => {
    await secondAdmin();
    await ctx.as('admin').patch('/api/settings').send({ refundApprovalEnabled: true, refundApprovalThreshold: 0 });
    const req = await refund(10_000);
    const id = req.body.request.id;
    expect((await ctx.as('reception').post(`/api/refund-requests/${id}/approve`)).status).toBe(403);
    const no = await ctx.as('admin2').post(`/api/refund-requests/${id}/reject`).send({ note: 'Баримт дутуу' });
    expect(no.status).toBe(200);
    expect(await ctx.db.select().from(refunds)).toHaveLength(0);
    const list = await ctx.as('admin').get('/api/refund-requests');
    expect(list.body.requests[0]).toMatchObject({ status: 'rejected', decisionNote: 'Баримт дутуу' });
  });

  it('батлах үед буцаах дүн үлдээгүй бол татгалзана', async () => {
    await secondAdmin();
    await ctx
      .as('admin')
      .patch('/api/settings')
      .send({ refundApprovalEnabled: true, refundApprovalThreshold: 100_000 });
    const req = await refund(150_000);
    await ctx.db.insert(refunds).values({ invoiceId, amount: 100_000, reason: 'Өмнө', refundedBy: b.admin });
    const res = await ctx.as('admin2').post(`/api/refund-requests/${req.body.request.id}/approve`);
    expect(res.status).toBe(400);
    const [row] = await ctx.db.select().from(invoices).where(eq(invoices.id, invoiceId));
    expect(row.voidedAt).toBeNull();
  });
});
