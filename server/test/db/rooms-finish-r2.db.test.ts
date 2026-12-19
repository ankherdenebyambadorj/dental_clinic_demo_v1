import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { appointments, auditLog, invoices, payments, rooms } from '../../db/schema';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '09:55'));
  b = await seedBasics(ctx);
});

/** An arrived filling (50,000₮) that the doctor has started. Returns the visit id. */
async function inTreatment() {
  const id = await book(ctx, b, localIso('2026-12-14', '10:00'));
  expect((await ctx.as('reception').post(`/api/appointments/${id}/arrive`)).status).toBe(200);
  const res = await ctx.as('doctor').post('/api/visits').send({ appointmentId: id });
  expect(res.status).toBe(201);
  return res.body.visit.id as string;
}

const finish = (visitId: string, body: object = {}, who = 'reception') =>
  ctx.as(who).post(`/api/visits/${visitId}/finish`).send(body);

describe('Эмчилгээ дуусгах: зөвхөн ресепшн, төлбөрийг тэр дор нь', () => {
  it('ресепшн дуусгаж, бэлнээр бүтэн төлбөр авна; орлогод тооцогдож үлдэгдэл 0', async () => {
    const visitId = await inTreatment();
    const res = await finish(visitId, { payment: { method: 'cash', amount: 50_000 } });
    expect(res.status).toBe(200);
    expect(res.body.invoice.total).toBe(50_000);
    expect(res.body.payment).toMatchObject({ amount: 50_000, method: 'cash' });
    expect(res.body.balance).toBe(0);
    const totals = await ctx.as('admin').get('/api/payments/day-totals?date=2026-12-14');
    expect(totals.body).toMatchObject({ cash: 50_000, net: 50_000 });
    expect(await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'payment.create'))).toHaveLength(1);
  });

  it('хэсэгчлэн картаар төлж болно; үлдэгдэл нэхэмжлэх дээр үлдэнэ', async () => {
    const res = await finish(await inTreatment(), { payment: { method: 'card', amount: 20_000 } });
    expect(res.status).toBe(200);
    expect(res.body.balance).toBe(30_000);
    const summary = await ctx.as('reception').get(`/api/invoices/${res.body.invoice.id}`);
    expect(summary.body).toMatchObject({ paid: 20_000, balance: 30_000 });
  });

  it('«Дараа төлнө»: төлбөргүй дуусгаж, бүтэн дүн үлдэгдэл болно', async () => {
    const res = await finish(await inTreatment(), {});
    expect(res.status).toBe(200);
    expect(res.body.payment).toBeNull();
    expect(res.body.balance).toBe(50_000);
    expect(await ctx.db.select().from(payments)).toHaveLength(0);
  });

  it('нэхэмжлэхээс их дүн, QPay, 0 дүнг татгалзаж юу ч өөрчлөхгүй', async () => {
    const visitId = await inTreatment();
    for (const payment of [
      { method: 'cash', amount: 60_000 },
      { method: 'qpay', amount: 10_000 },
      { method: 'card', amount: 0 },
    ]) {
      const res = await finish(visitId, { payment });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/[А-Яа-яӨөҮү]/);
    }
    expect(await ctx.db.select().from(invoices)).toHaveLength(0);
    const [appt] = await ctx.db.select().from(appointments);
    expect(appt.status).toBe('in_treatment');
  });

  it('эмч, админ дуусгах эрхгүй; эмч эмчилгээ эхлүүлсээр байна, ресепшн эхлүүлэхгүй', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '10:00'));
    await ctx.as('reception').post(`/api/appointments/${id}/arrive`);
    expect((await ctx.as('reception').post('/api/visits').send({ appointmentId: id })).status).toBe(403);
    const started = await ctx.as('doctor').post('/api/visits').send({ appointmentId: id });
    expect(started.status).toBe(201);
    for (const who of ['doctor', 'admin']) {
      const res = await finish(started.body.visit.id, {}, who);
      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/[А-Яа-яӨөҮү]/);
    }
  });

  it('дуусгасны дараа өрөө "цэвэрлэж байна" болохгүй, дараагийн өвчтөнийг шууд оруулна', async () => {
    await finish(await inTreatment());
    const [room] = await ctx.db.select().from(rooms).where(eq(rooms.id, b.room1));
    expect(room.status).toBe('ready');
    const next = await book(ctx, b, localIso('2026-12-14', '10:30'), { patientId: b.patient2 });
    await ctx.as('reception').post(`/api/appointments/${next}/arrive`);
    const seat = await ctx.as('reception').post(`/api/appointments/${next}/seat`).send({ roomId: b.room1 });
    expect(seat.status).toBe(201);
  });
});

describe('Өрөөнд эмч оноох', () => {
  it('админ өрөөнд эмч онооно, арилгана; өрөөний жагсаалтад эмч харагдана', async () => {
    const res = await ctx.as('admin').patch(`/api/rooms/${b.room1}`).send({ doctorId: b.doctor });
    expect(res.status).toBe(200);
    expect(res.body.room.doctorId).toBe(b.doctor);
    const list = await ctx.as('reception').get('/api/rooms');
    expect(list.body.rooms.find((r: { id: string }) => r.id === b.room1)).toMatchObject({ doctorId: b.doctor });
    const cleared = await ctx.as('admin').patch(`/api/rooms/${b.room1}`).send({ doctorId: null });
    expect(cleared.body.room.doctorId).toBeNull();
  });

  it('эмч биш ажилтан онооход татгалзана; ресепшн оноож чадахгүй', async () => {
    const notDoctor = await ctx.as('admin').patch(`/api/rooms/${b.room1}`).send({ doctorId: b.reception });
    expect(notDoctor.status).toBe(400);
    expect(notDoctor.body.message).toMatch(/эмч/);
    expect((await ctx.as('reception').patch(`/api/rooms/${b.room1}`).send({ doctorId: b.doctor })).status).toBe(403);
  });
});
