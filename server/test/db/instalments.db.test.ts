import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, instalmentPlans, invoices } from '../../db/schema';
import { linkedPatient, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;
let invoiceId: string;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '10:00'));
  b = await seedBasics(ctx);
  await linkedPatient(ctx, 'patient', b.patient1);
  const [inv] = await ctx.db.insert(invoices).values({ patientId: b.patient1, total: 300_000 }).returning();
  invoiceId = inv.id;
});

const PLAN = [
  { dueDate: '2026-12-20', amount: 100_000 },
  { dueDate: '2027-01-20', amount: 100_000 },
  { dueDate: '2027-02-20', amount: 100_000 },
];
const setPlan = (items: object[], token = 'reception') =>
  ctx.as(token).put(`/api/invoices/${invoiceId}/instalments`).send({ items });
const pay = (amount: number) =>
  ctx.as('reception').post(`/api/invoices/${invoiceId}/payments`).send({ amount, method: 'cash' });
const patientInvoice = async () =>
  ((await ctx.as('patient').get('/api/me/invoices')).body.invoices as { id: string; nextPayment: unknown }[]).find(
    (i) => i.id === invoiceId,
  );

describe('Хуваан төлөх', () => {
  it('ресепшн үлдэгдлийг хувааж, өвчтөн дараагийн төлөх огноог харна', async () => {
    const res = await setPlan(PLAN);
    expect(res.status).toBe(200);
    expect((await patientInvoice())?.nextPayment).toEqual({ dueDate: '2026-12-20', amount: 100_000, overdue: false });

    await pay(150_000);
    expect((await patientInvoice())?.nextPayment).toEqual({ dueDate: '2027-01-20', amount: 50_000, overdue: false });
    const staffView = await ctx.as('reception').get(`/api/invoices/${invoiceId}`);
    expect(staffView.body.instalments.items).toHaveLength(3);
    expect(staffView.body.instalments.next).toMatchObject({ dueDate: '2027-01-20', amount: 50_000 });

    const audit = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'instalments.set'));
    expect(audit).toHaveLength(1);
  });

  it('хуваарь гаргасны дараах төлбөрийг л тооцно; огноо өнгөрвөл хоцорсон гэж харуулна', async () => {
    await pay(100_000);
    expect(
      (
        await setPlan([
          { dueDate: '2026-12-20', amount: 100_000 },
          { dueDate: '2027-01-20', amount: 100_000 },
        ])
      ).status,
    ).toBe(200);
    ctx.clock.current = new Date(localIso('2026-12-21', '10:00'));
    expect((await patientInvoice())?.nextPayment).toEqual({ dueDate: '2026-12-20', amount: 100_000, overdue: true });
  });

  it('шинэ хуваарь хуучныг шалтгаантай хүчингүй болгоно, устгахгүй', async () => {
    await setPlan(PLAN);
    await setPlan([{ dueDate: '2027-03-01', amount: 300_000 }]);
    const plans = await ctx.db.select().from(instalmentPlans).where(eq(instalmentPlans.invoiceId, invoiceId));
    expect(plans).toHaveLength(2);
    expect(plans.filter((p) => p.voidedAt).map((p) => p.voidReason)).toEqual(['Шинэ хуваарь гаргасан']);
    expect((await patientInvoice())?.nextPayment).toMatchObject({ dueDate: '2027-03-01', amount: 300_000 });

    const cancelled = await ctx
      .as('reception')
      .post(`/api/invoices/${invoiceId}/instalments/void`)
      .send({ reason: 'Нэг дор төлнө' });
    expect(cancelled.status).toBe(200);
    expect((await patientInvoice())?.nextPayment).toBeNull();
  });

  it('нийлбэр буруу, өнгөрсөн огноо, хүчингүй нэхэмжлэхийг татгалзана', async () => {
    const wrong = await setPlan([{ dueDate: '2027-01-20', amount: 200_000 }]);
    expect(wrong.status).toBe(400);
    expect(wrong.body.code).toBe('invalid_instalments');
    expect((await setPlan([{ dueDate: '2026-12-01', amount: 300_000 }])).status).toBe(400);
    await ctx.db
      .update(invoices)
      .set({ voidedAt: new Date(), voidReason: 'Туршилт' })
      .where(eq(invoices.id, invoiceId));
    expect((await setPlan(PLAN)).status).toBe(409);
  });

  it('эмч болон өвчтөн хуваарь гаргах эрхгүй', async () => {
    expect((await setPlan(PLAN, 'doctor')).status).toBe(403);
    expect((await setPlan(PLAN, 'patient')).status).toBe(403);
  });

  it('хуваарьгүй хүчингүйжүүлэлтийг татгалзана', async () => {
    const res = await ctx
      .as('reception')
      .post(`/api/invoices/${invoiceId}/instalments/void`)
      .send({ reason: 'Туршилт' });
    expect(res.status).toBe(404);
  });
});
