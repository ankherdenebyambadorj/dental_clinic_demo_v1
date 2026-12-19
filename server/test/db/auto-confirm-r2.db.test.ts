import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { appointments } from '../../db/schema';
import { book, linkedPatient, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
  await linkedPatient(ctx, 'patient', b.patient1);
});

let ip = 0;
const bookOnline = (startsAt: string, phone = '88003300') =>
  ctx.api
    .post('/api/public/bookings')
    .set('X-Forwarded-For', `10.7.0.${++ip}`)
    .send({ branchId: b.branchId, serviceId: b.filling, doctorId: b.doctor, startsAt, fullName: 'Онлайн Шууд', phone });
const bookInApp = (startsAt: string) =>
  ctx
    .as('patient')
    .post('/api/me/appointments')
    .send({ branchId: b.branchId, serviceId: b.filling, doctorId: b.doctor, startsAt });
const getAppt = async (id: string) => (await ctx.db.select().from(appointments).where(eq(appointments.id, id)))[0];

describe('Онлайн захиалга шууд баталгаажна (R2.7)', () => {
  it('вэбээс авсан цаг шууд "confirmed" болно', async () => {
    const res = await bookOnline(localIso('2026-12-15', '10:00'));
    expect(res.status).toBe(201);
    expect(res.body.appointment.status).toBe('confirmed');
  });

  it('аппаас авсан цаг шууд "confirmed" болно', async () => {
    const res = await bookInApp(localIso('2026-12-15', '10:00'));
    expect(res.status).toBe(201);
    expect((await getAppt(res.body.appointment.id)).status).toBe('confirmed');
  });

  it('аппаас шилжүүлсэн шинэ цаг "confirmed" хэвээр байна', async () => {
    const id = await book(ctx, b, localIso('2026-12-16', '09:00'));
    expect(
      (
        await ctx
          .as('patient')
          .post(`/api/me/appointments/${id}/move`)
          .send({ startsAt: localIso('2026-12-16', '11:00') })
      ).status,
    ).toBe(200);
    expect(await getAppt(id)).toMatchObject({ status: 'confirmed', moveCount: 1 });
  });

  it('давхар захиалга үүсэхгүй: авсан цаг сул цагаас хасагдаж, ижил цагийг татгалзана', async () => {
    expect((await bookOnline(localIso('2026-12-15', '10:00'), '88003301')).status).toBe(201);
    const slots = await ctx.api
      .get('/api/public/free-slots')
      .query({ branchId: b.branchId, serviceId: b.filling, doctorId: b.doctor, date: '2026-12-15' });
    expect(slots.body.slots.map((s: { time: string }) => s.time)).not.toContain('10:00');
    const again = await bookOnline(localIso('2026-12-15', '10:00'), '88003302');
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('slot_taken');
  });

  it('олон удаа ирээгүй өвчтөний цаг баталгаажиж, ресепшнд ⚠️ тэмдэгтэй харагдана', async () => {
    for (const date of ['2026-12-14', '2026-12-15', '2026-12-16']) {
      ctx.clock.current = new Date(localIso(date, '08:00'));
      const id = await book(ctx, b, localIso(date, '10:00'));
      ctx.clock.current = new Date(localIso(date, '11:00'));
      expect((await ctx.as('reception').post(`/api/appointments/${id}/no-show`)).status).toBe(200);
    }
    ctx.clock.current = new Date(localIso('2026-12-17', '08:00'));
    const res = await bookInApp(localIso('2026-12-18', '10:00'));
    expect(await getAppt(res.body.appointment.id)).toMatchObject({ status: 'confirmed', needsReview: true });
    const day = await ctx.as('reception').get('/api/appointments').query({ date: '2026-12-18' });
    expect(day.body.appointments[0]).toMatchObject({ status: 'confirmed', needsReview: true });
    expect((await ctx.as('reception').get('/api/badges')).body.flaggedBookings).toBe(1);
  });

  it('энгийн захиалгад ⚠️ тэмдэг тавихгүй', async () => {
    const res = await bookInApp(localIso('2026-12-15', '10:00'));
    expect((await getAppt(res.body.appointment.id)).needsReview).toBe(false);
    expect((await ctx.as('reception').get('/api/badges')).body.flaggedBookings).toBe(0);
  });
});

describe('Баталгаажуулах хүсэлтийн жагсаалт хасагдсан (R2.7)', () => {
  it('/appointments/requests хаяг байхгүй болсон', async () => {
    expect((await ctx.as('reception').get('/api/appointments/requests')).status).toBe(404);
  });
});

describe('Нэг утсанд онлайн захиалгын хязгаар (дүрэм 7)', () => {
  it('баталгаажсан 2 онлайн захиалгатай утсаар 3 дахийг татгалзана', async () => {
    expect((await bookOnline(localIso('2026-12-15', '10:00'))).status).toBe(201);
    expect((await bookOnline(localIso('2026-12-16', '10:00'))).status).toBe(201);
    const third = await bookOnline(localIso('2026-12-17', '10:00'));
    expect(third.status).toBe(409);
    expect(third.body.code).toBe('too_many_open_requests');
  });

  it('ресепшний бүртгэсэн цаг онлайн хязгаарт тооцогдохгүй', async () => {
    await book(ctx, b, localIso('2026-12-15', '09:00'));
    await book(ctx, b, localIso('2026-12-16', '09:00'));
    const [p] = await ctx.db.select().from(appointments);
    const phone = (await ctx.as('reception').get(`/api/patients/${p.patientId}`)).body.patient.phone as string;
    const res = await ctx.api
      .post('/api/public/bookings')
      .set('X-Forwarded-For', `10.7.1.${++ip}`)
      .send({
        branchId: b.branchId,
        serviceId: b.filling,
        startsAt: localIso('2026-12-17', '10:00'),
        fullName: 'Шинэ Хүн',
        phone,
      });
    expect(res.status).toBe(201);
  });
});
