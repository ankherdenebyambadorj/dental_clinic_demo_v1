import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { invoices, payments } from '../../db/schema';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

const dayList = async () =>
  (await ctx.as('reception').get('/api/appointments?date=2026-12-14')).body.appointments as Array<{
    id: string;
    status: string;
    arrivedAt: string | null;
    callResult: string | null;
  }>;

describe('Ирсэн цаг, хүлээсэн хугацаа', () => {
  it('"Ирсэн" дарахад ирсэн цагийг хадгалж, өнөөдрийн жагсаалтад өгнө', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '10:00'));
    ctx.clock.current = new Date(localIso('2026-12-14', '09:50'));
    expect((await ctx.as('reception').post(`/api/appointments/${id}/arrive`)).status).toBe(200);
    const row = (await dayList()).find((a) => a.id === id);
    expect(row?.arrivedAt).toBe(localIso('2026-12-14', '09:50'));
  });

  it('баталгаажуулахад ирсэн цаг тавигдахгүй; дууссан цагийг дахин "ирсэн" болгохгүй', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '10:00'));
    await ctx.as('reception').post(`/api/appointments/${id}/confirm`);
    expect((await dayList()).find((a) => a.id === id)?.arrivedAt).toBeNull();
    await ctx.as('reception').post(`/api/appointments/${id}/cancel`).send({ reason: 'Туршилт' });
    expect((await ctx.as('reception').post(`/api/appointments/${id}/arrive`)).status).toBe(409);
  });
});

describe('Өмнөх эмч, үйлчилгээг санал болгох', () => {
  it('ресепшн өвчтөний сүүлийн цуцлаагүй захиалгын эмч, үйлчилгээг авна', async () => {
    await book(ctx, b, localIso('2026-12-14', '10:00'), { doctorId: b.doctor2, roomId: b.room2, serviceId: b.consult });
    const cancelled = await book(ctx, b, localIso('2026-12-15', '10:00'));
    await ctx.as('reception').post(`/api/appointments/${cancelled}/cancel`).send({ reason: 'Туршилт' });
    const res = await ctx.as('reception').get(`/api/patients/${b.patient1}/last-booking`);
    expect(res.status).toBe(200);
    expect(res.body.last).toEqual({ doctorId: b.doctor2, serviceId: b.consult });
  });

  it('захиалгагүй өвчтөнд хоосон; эмч өөрийн биш өвчтөнийхийг харахгүй', async () => {
    expect((await ctx.as('reception').get(`/api/patients/${b.patient2}/last-booking`)).body.last).toBeNull();
    expect((await ctx.as('doctor').get(`/api/patients/${b.patient2}/last-booking`)).status).toBe(403);
  });
});

describe('Залгасан дуудлагын үр дүн нэг товчоор', () => {
  let soon: string;
  beforeEach(async () => {
    soon = await book(ctx, b, localIso('2026-12-14', '10:00'));
    ctx.clock.current = new Date(localIso('2026-12-14', '09:52'));
  });
  const result = (value: string, token = 'reception') =>
    ctx.as(token).post(`/api/appointments/${soon}/call-result`).send({ result: value });
  const calls = async () => (await ctx.as('reception').get('/api/reminders')).body.calls as Array<{ id: string }>;

  it('"Ирнэ" бол баталгаажиж, сануулгаас алга болно', async () => {
    const res = await result('coming');
    expect(res.status).toBe(200);
    expect(res.body.appointment.status).toBe('confirmed');
    expect(res.body.appointment.callResult).toBe('coming');
    expect(await calls()).toHaveLength(0);
  });

  it('"Утас аваагүй" бол тэмдэглээд 5 минутын дараа дахин сануулна', async () => {
    expect((await result('no_answer')).body.appointment.callResult).toBe('no_answer');
    expect(await calls()).toHaveLength(0);
    ctx.clock.current = new Date(localIso('2026-12-14', '09:57'));
    expect((await calls()).map((c) => c.id)).toEqual([soon]);
  });

  it('"Цуцална" бол шалтгаантай цуцалж, дахин мэдэгдэх дуудлага үүсгэхгүй', async () => {
    const res = await result('cancel');
    expect(res.body.appointment.status).toBe('cancelled');
    expect(res.body.appointment.cancelReason).toBe('Утсаар цуцалсан');
    const list = await ctx.as('reception').get('/api/reminders');
    expect(list.body.inform).toHaveLength(0);
  });

  it('буруу үр дүн, админ, эмч, цуцлагдсан цагийг татгалзана', async () => {
    expect((await result('maybe')).status).toBe(400);
    expect((await result('coming', 'admin')).status).toBe(403);
    expect((await result('coming', 'doctor')).status).toBe(403);
    await result('cancel');
    expect((await result('coming')).status).toBe(409);
  });
});

describe('Давхардсан өвчтөн бүртгэхээс сэрэмжлүүлэх', () => {
  const create = (body: object) => ctx.as('reception').post('/api/patients').send(body);

  it('ижил нэртэй өвчтөн байвал хадгалахаас өмнө 409 сэрэмжлүүлэг өгнө', async () => {
    const res = await create({ fullName: '  туршилт   бат ', phone: '88001122' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('possible_duplicate');
    expect(res.body.message).toMatch(/Туршилт Бат/);
    expect(res.body.message).not.toMatch(/99110011/);
  });

  it('утас нь нэг оронгоор зөрүүтэй бол сэрэмжлүүлнэ', async () => {
    expect((await create({ fullName: 'Өөр Хүн', phone: '99110012' })).status).toBe(409);
  });

  it('шалгаад "шинэ өвчтөн" гэж баталбал хадгална; огт өөр бол шууд хадгална', async () => {
    expect((await create({ fullName: 'Туршилт Бат', phone: '88001122', confirmDuplicate: true })).status).toBe(201);
    expect((await create({ fullName: 'Шинэ Хүн', phone: '88776655' })).status).toBe(201);
  });

  it('ресепшн хайлтаар төстэй өвчтөнийг урьдчилан харна; эмчид энэ эрх байхгүй', async () => {
    const res = await ctx.as('reception').get('/api/patients/similar?fullName=Туршилт%20Бат&phone=88001122');
    expect(res.status).toBe(200);
    expect(res.body.patients.map((p: { id: string }) => p.id)).toEqual([b.patient1]);
    expect((await ctx.as('doctor').get('/api/patients/similar?fullName=a&phone=88001122')).status).toBe(403);
  });
});

describe('Өдрийн хаалт: Бэлэн, Карт, Данс тусдаа', () => {
  it('өнөөдрийн төлбөрийг төрлөөр нь нийлүүлж, хүчингүй болгосныг тооцохгүй', async () => {
    const [inv] = await ctx.db.insert(invoices).values({ patientId: b.patient1, total: 300_000 }).returning();
    const pay = (amount: number, method: string) =>
      ctx.as('reception').post(`/api/invoices/${inv.id}/payments`).send({ amount, method });
    await pay(50_000, 'cash');
    await pay(20_000, 'cash');
    await pay(30_000, 'card');
    const voided = (await pay(40_000, 'transfer')).body.payment.id as string;
    await ctx.db
      .update(payments)
      .set({ voidedAt: ctx.clock.now(), voidReason: 'Буруу оруулсан' })
      .where(eq(payments.id, voided));
    await pay(10_000, 'transfer');
    await ctx.as('admin').post(`/api/invoices/${inv.id}/refunds`).send({ amount: 5_000, reason: 'Туршилт' });
    ctx.clock.current = new Date(localIso('2026-12-15', '09:00'));
    await pay(1_000, 'cash');

    const res = await ctx.as('reception').get('/api/payments/day-totals?date=2026-12-14');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      date: '2026-12-14',
      cash: 70_000,
      card: 30_000,
      transfer: 10_000,
      refunds: 5_000,
      net: 105_000,
      count: 4,
    });
  });

  it('эмч өдрийн хаалт харахгүй; буруу огноог татгалзана', async () => {
    expect((await ctx.as('doctor').get('/api/payments/day-totals?date=2026-12-14')).status).toBe(403);
    expect((await ctx.as('reception').get('/api/payments/day-totals?date=2026-13-40')).status).toBe(400);
  });
});
