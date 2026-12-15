import { strFromU8, unzipSync } from 'fflate';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  appointments,
  auditLog,
  invoices,
  monthlyReports,
  payments,
  qpayCharges,
  settings,
  timeEntries,
  visits,
} from '../../db/schema';
import { FakeQpayGateway } from '../../integrations/qpay';
import { zonedToUtc } from '../../lib/time';
import { linkedPatient, seedBasics, type Basics } from '../fixtures';
import { createTestContext, resetDb } from '../harness';

const qpay = new FakeQpayGateway();
const ctx = createTestContext({ qpay });
afterAll(() => ctx.close());
let b: Basics;
let invoiceId: string;

beforeEach(async () => {
  await resetDb(ctx.db);
  b = await seedBasics(ctx);
  ctx.clock.current = zonedToUtc('2026-12-14', 10 * 60);
  const [inv] = await ctx.db.insert(invoices).values({ patientId: b.patient1, total: 150_000 }).returning();
  invoiceId = inv.id;
});

/** A finished November visit by `doctorId` with a 100,000₮ cash payment, and 10 h on the clock. */
async function novemberWork(doctorId: string) {
  const startsAt = zonedToUtc('2026-11-10', 10 * 60);
  const [a] = await ctx.db
    .insert(appointments)
    .values({
      branchId: b.branchId,
      roomId: b.room1,
      doctorId,
      patientId: b.patient2,
      serviceId: b.filling,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 30 * 60_000),
      status: 'done',
      source: 'staff',
    })
    .returning();
  const [v] = await ctx.db
    .insert(visits)
    .values({ appointmentId: a.id, patientId: b.patient2, doctorId, status: 'done' })
    .returning();
  const [inv] = await ctx.db
    .insert(invoices)
    .values({ patientId: b.patient2, visitId: v.id, total: 100_000, createdAt: startsAt })
    .returning();
  await ctx.db
    .insert(payments)
    .values({ invoiceId: inv.id, amount: 100_000, method: 'cash', receivedBy: b.reception, createdAt: startsAt });
  await ctx.db.insert(timeEntries).values({
    staffId: doctorId,
    clockIn: zonedToUtc('2026-11-10', 9 * 60),
    clockOut: zonedToUtc('2026-11-10', 19 * 60),
  });
}

describe('Эмчийн цалин: шимтгэлийн хувь, цагийн хөлс', () => {
  it('админ эмчид хувь, цагийн хөлс тохируулна; сарын эцсийн тооцоо орлого, ирцийн цагаас бодогдоно', async () => {
    await novemberWork(b.doctor);
    const set = await ctx
      .as('admin')
      .patch(`/api/staff/${b.doctor}/pay`)
      .send({ commissionPercent: 30, hourlyRate: 5_000 });
    expect(set.status).toBe(200);
    const run = await ctx.as('admin').post('/api/reports/doctor-pay').send({ month: '2026-11' });
    expect(run.status).toBe(201);
    const row = run.body.run.rows.find((r: { staffId: string }) => r.staffId === b.doctor);
    expect(row).toMatchObject({
      revenue: 100_000,
      commissionPercent: 30,
      commission: 30_000,
      minutes: 600,
      hourlyPay: 50_000,
      total: 80_000,
    });
    const audit = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'pay_run.create'));
    expect(audit).toHaveLength(1);
  });

  it('100-аас их хувь, эмч биш хүнд хувь, ресепшн тохируулахыг татгалзана', async () => {
    expect(
      (await ctx.as('admin').patch(`/api/staff/${b.doctor}/pay`).send({ commissionPercent: 101, hourlyRate: 0 }))
        .status,
    ).toBe(400);
    expect(
      (await ctx.as('admin').patch(`/api/staff/${b.reception}/pay`).send({ commissionPercent: 10, hourlyRate: 0 }))
        .status,
    ).toBe(400);
    expect(
      (await ctx.as('reception').patch(`/api/staff/${b.doctor}/pay`).send({ commissionPercent: 10, hourlyRate: 0 }))
        .status,
    ).toBe(403);
  });

  it('дуусаагүй сарын тооцоог хадгалахгүй; ресепшн тооцоо хийх эрхгүй', async () => {
    const res = await ctx.as('admin').post('/api/reports/doctor-pay').send({ month: '2026-12' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('month_not_over');
    expect((await ctx.as('reception').post('/api/reports/doctor-pay').send({ month: '2026-11' })).status).toBe(403);
  });
});

describe('Тайлан Excel, PDF', () => {
  it('админ сарын тайланг .xlsx, .pdf-ээр татна; аудит бичигдэнэ', async () => {
    await novemberWork(b.doctor);
    const xlsx = await ctx
      .as('admin')
      .get('/api/reports/export?month=2026-11&format=xlsx')
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');
    const parts = unzipSync(new Uint8Array(xlsx.body as Buffer));
    const all = Object.values(parts)
      .map((p) => strFromU8(p))
      .join('');
    expect(all).toContain('100000');
    const pdf = await ctx.as('admin').get('/api/reports/export?month=2026-11&format=pdf');
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'report.export'))).toHaveLength(2);
  });

  it('ресепшн, эмч тайлан татах эрхгүй; буруу формат татгалзана', async () => {
    expect((await ctx.as('reception').get('/api/reports/export?month=2026-11&format=xlsx')).status).toBe(403);
    expect((await ctx.as('doctor').get('/api/reports/export?month=2026-11&format=pdf')).status).toBe(403);
    expect((await ctx.as('admin').get('/api/reports/export?month=2026-11&format=doc')).status).toBe(400);
  });
});

describe('Сар бүрийн 1-нд өмнөх сарын тайлан', () => {
  it('1-нд өмнөх сарын тайлан нэг удаа бэлдэгдэж, админ жагсаалтаас татна', async () => {
    await novemberWork(b.doctor);
    ctx.clock.current = zonedToUtc('2026-12-01', 6 * 60);
    const first = await ctx.as('admin').get('/api/reports/monthly');
    expect(first.status).toBe(200);
    expect(first.body.reports.map((r: { month: string }) => r.month)).toEqual(['2026-11']);
    await ctx.as('admin').get('/api/reports/monthly');
    expect(await ctx.db.select().from(monthlyReports)).toHaveLength(1);
    const file = await ctx.as('admin').get('/api/reports/monthly/2026-11?format=pdf');
    expect(file.status).toBe(200);
  });

  it('ресепшн сарын тайлангийн жагсаалт харах эрхгүй', async () => {
    expect((await ctx.as('reception').get('/api/reports/monthly')).status).toBe(403);
  });
});

describe('Өдрийн бэлэн мөнгөний хаалт', () => {
  beforeEach(async () => {
    await ctx.as('reception').post(`/api/invoices/${invoiceId}/payments`).send({ amount: 100_000, method: 'cash' });
  });

  it('ресепшн тоолсон бэлэн мөнгөө оруулна; зөрүү, шалтгаан хадгалагдана', async () => {
    const res = await ctx
      .as('reception')
      .post('/api/cash-closings')
      .send({ date: '2026-12-14', counted: 95_000, reason: 'Хариулт буруу өгсөн' });
    expect(res.status).toBe(201);
    expect(res.body.closing).toMatchObject({ expected: 100_000, counted: 95_000, difference: -5_000 });
    const read = await ctx.as('admin').get('/api/cash-closings?date=2026-12-14');
    expect(read.body.closing.difference).toBe(-5_000);
  });

  it('зөрүүтэй боловч шалтгаангүй, нэг өдөр хоёр дахь удаа, ирээдүйн өдөр, эмчийг татгалзана', async () => {
    const noReason = await ctx
      .as('reception')
      .post('/api/cash-closings')
      .send({ date: '2026-12-14', counted: 90_000, reason: '' });
    expect(noReason.status).toBe(400);
    expect(noReason.body.code).toBe('reason_required');
    expect(
      (await ctx.as('reception').post('/api/cash-closings').send({ date: '2026-12-14', counted: 100_000, reason: '' }))
        .status,
    ).toBe(201);
    expect(
      (await ctx.as('reception').post('/api/cash-closings').send({ date: '2026-12-14', counted: 100_000, reason: '' }))
        .status,
    ).toBe(409);
    expect(
      (await ctx.as('reception').post('/api/cash-closings').send({ date: '2026-12-15', counted: 0, reason: '' }))
        .status,
    ).toBe(400);
    expect(
      (await ctx.as('doctor').post('/api/cash-closings').send({ date: '2026-12-13', counted: 0, reason: '' })).status,
    ).toBe(403);
  });
});

describe('QPay', () => {
  const enable = () => ctx.db.update(settings).set({ qpayEnabled: true });
  const charge = (token = 'reception') => ctx.as(token).post(`/api/invoices/${invoiceId}/qpay`).send({});
  const callback = (id: string, token: string) => ctx.api.post(`/api/public/qpay/callback/${id}?t=${token}`).send({});
  const tokenOf = (url: string) => new URL(url).searchParams.get('t') ?? '';

  it('унтраалттай үед QR үүсгэхгүй', async () => {
    const res = await charge();
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('qpay_off');
  });

  it('QR үүсгээд, QPay баталгаажуулсны дараа төлбөр автоматаар бичигдэж үлдэгдэл 0 болно; давтан callback хоёр дахь төлбөр бичихгүй', async () => {
    await enable();
    const res = await charge();
    expect(res.status).toBe(201);
    expect(res.body.charge).toMatchObject({ amount: 150_000, status: 'pending' });
    expect(res.body.charge.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    const row = [...qpay.invoices.entries()].at(-1);
    if (!row) throw new Error('no fake invoice');
    const [qpayId, fake] = row;
    // Before the money arrives the callback records nothing.
    expect((await callback(res.body.charge.id, tokenOf(fake.callbackUrl))).body.status).toBe('pending');
    qpay.markPaid(qpayId);
    const first = await callback(res.body.charge.id, tokenOf(fake.callbackUrl));
    expect(first.status).toBe(200);
    expect(first.body.status).toBe('paid');
    const again = await callback(res.body.charge.id, tokenOf(fake.callbackUrl));
    expect(again.body.status).toBe('paid');
    const rows = await ctx.db.select().from(payments).where(eq(payments.invoiceId, invoiceId));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ amount: 150_000, method: 'qpay', receivedBy: null });
    const status = await ctx.as('reception').get(`/api/qpay-charges/${res.body.charge.id}`);
    expect(status.body.charge.status).toBe('paid');
    expect(status.body.balance).toBe(0);
  });

  it('нэг нэхэмжлэхэд зэрэг хоёр QR хүсвэл зөвхөн нэг нь хүчинтэй үлдэнэ; хуучин QR-ын төлбөр шалгах төлөвт орно', async () => {
    await enable();
    // Several at once (two tabs, a double tap): the requests overlap inside the database.
    const all = await Promise.all(Array.from({ length: 8 }, () => charge()));
    expect(all.map((r) => r.status)).toEqual(Array(8).fill(201));
    const rows = await ctx.db.select().from(qpayCharges).where(eq(qpayCharges.invoiceId, invoiceId));
    expect(rows.filter((r) => r.status === 'pending')).toHaveLength(1);
    expect(rows.filter((r) => r.status === 'cancelled')).toHaveLength(7);
  });

  it('буруу түлхүүртэй callback-ийг татгалзаж, төлбөр бичихгүй', async () => {
    await enable();
    const res = await charge();
    const [qpayId] = [...qpay.invoices.keys()].slice(-1);
    qpay.markPaid(qpayId);
    expect((await callback(res.body.charge.id, 'wrong-token')).status).toBe(403);
    expect(await ctx.db.select().from(payments).where(eq(payments.invoiceId, invoiceId))).toHaveLength(0);
  });

  it('QR гарснаас хойш үлдэгдэл багассан бол илүү дүнг бичихгүй, шалгах төлөвт оруулна', async () => {
    await enable();
    const res = await charge();
    const [[qpayId, fake]] = [...qpay.invoices.entries()].slice(-1);
    await ctx.as('reception').post(`/api/invoices/${invoiceId}/payments`).send({ amount: 100_000, method: 'cash' });
    qpay.markPaid(qpayId);
    const cb = await callback(res.body.charge.id, tokenOf(fake.callbackUrl));
    expect(cb.body.status).toBe('review');
    expect(await ctx.db.select().from(payments).where(eq(payments.method, 'qpay'))).toHaveLength(0);
  });

  it('өвчтөн /app-аас өөрийн нэхэмжлэхийг QPay-ээр төлнө; бусдын нэхэмжлэхэд хүрэхгүй; эмч QR үүсгэхгүй', async () => {
    await enable();
    await linkedPatient(ctx, 'pat1', b.patient1);
    await linkedPatient(ctx, 'pat2', b.patient2);
    const mine = await ctx.as('pat1').post(`/api/me/invoices/${invoiceId}/qpay`).send({});
    expect(mine.status).toBe(201);
    expect((await ctx.as('pat1').get(`/api/me/qpay-charges/${mine.body.charge.id}`)).body.charge.status).toBe(
      'pending',
    );
    expect((await ctx.as('pat2').post(`/api/me/invoices/${invoiceId}/qpay`).send({})).status).toBe(404);
    expect((await ctx.as('pat2').get(`/api/me/qpay-charges/${mine.body.charge.id}`)).status).toBe(404);
    expect((await charge('doctor')).status).toBe(403);
  });
});
