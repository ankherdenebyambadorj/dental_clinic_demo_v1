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

const getAppt = async (id: string) => (await ctx.db.select().from(appointments).where(eq(appointments.id, id)))[0];
const cancel = (id: string, body: object = {}) =>
  ctx.as('patient').post(`/api/me/appointments/${id}/cancel`).send(body);
const move = (id: string, startsAt: string) =>
  ctx.as('patient').post(`/api/me/appointments/${id}/move`).send({ startsAt });

async function requestAsPatient(startsAt: string) {
  const res = await ctx
    .as('patient')
    .post('/api/me/appointments')
    .send({ branchId: b.branchId, serviceId: b.filling, doctorId: b.doctor, startsAt });
  expect(res.status).toBe(201);
  return res.body.appointment.id as string;
}

describe('Өвчтөн цуцлах (дүрэм 4)', () => {
  it('хуучин баталгаажаагүй хүсэлтийг хэзээ ч цуцална', async () => {
    const id = await requestAsPatient(localIso('2026-12-14', '09:30'));
    // Bookings are confirmed at once now; rows saved before R2.7 can still be "requested".
    await ctx.db.update(appointments).set({ status: 'requested' }).where(eq(appointments.id, id));
    const res = await cancel(id);
    expect(res.status).toBe(200);
    expect((await getAppt(id)).status).toBe('cancelled');
  });

  it('аппаас авсан цаг шууд баталгаажих тул 2 цагаас бага үлдсэн бол ресепшн рүү залгана', async () => {
    const id = await requestAsPatient(localIso('2026-12-14', '09:30'));
    const res = await cancel(id);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('call_reception');
    expect((await getAppt(id)).status).toBe('confirmed');
  });

  it('24 цагаас өмнө чөлөөтэй цуцална', async () => {
    const id = await book(ctx, b, localIso('2026-12-15', '09:00'));
    expect((await cancel(id)).status).toBe(200);
    expect((await getAppt(id)).lateCancel).toBe(false);
  });

  it('2-24 цагийн хооронд шалтгаангүй бол татгалзаж, шалтгаантай бол late_cancel', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '15:00'));
    const noReason = await cancel(id);
    expect(noReason.status).toBe(400);
    expect(noReason.body.code).toBe('reason_required');
    expect((await cancel(id, { reason: 'Ажил гарсан' })).status).toBe(200);
    const row = await getAppt(id);
    expect(row).toMatchObject({ status: 'cancelled', lateCancel: true, cancelReason: 'Ажил гарсан' });
  });

  it('2 цагаас бага үлдсэн бол ресепшн рүү залгахыг хэлнэ', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '09:30'));
    const res = await cancel(id, { reason: 'x' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('call_reception');
    expect((await getAppt(id)).status).toBe('confirmed');
  });

  it('өөр өвчтөний цагийг цуцалж чадахгүй', async () => {
    const id = await book(ctx, b, localIso('2026-12-15', '09:00'), { patientId: b.patient2 });
    expect((await cancel(id)).status).toBe(404);
  });
});

describe('Өвчтөн шилжүүлэх (дүрэм 4)', () => {
  it('24 цагаас өмнө шилжүүлж, шинэ цаг баталгаажсан хэвээр, 2 удаагаас илүүг татгалзана', async () => {
    const id = await book(ctx, b, localIso('2026-12-16', '09:00'));
    const first = await move(id, localIso('2026-12-16', '11:00'));
    expect(first.status).toBe(200);
    let row = await getAppt(id);
    expect(row).toMatchObject({ status: 'confirmed', moveCount: 1 });
    expect(row.startsAt.toISOString()).toBe(localIso('2026-12-16', '11:00'));

    expect((await move(id, localIso('2026-12-16', '12:00'))).status).toBe(200);
    const third = await move(id, localIso('2026-12-16', '13:00'));
    expect(third.status).toBe(409);
    expect(third.body.code).toBe('max_moves');
    row = await getAppt(id);
    expect(row.startsAt.toISOString()).toBe(localIso('2026-12-16', '12:00'));
  });

  it('шинэ цаг завгүй бол хуучин цаг хэвээр үлдэнэ', async () => {
    const id = await book(ctx, b, localIso('2026-12-16', '09:00'));
    await book(ctx, b, localIso('2026-12-16', '11:00'), { patientId: b.patient2, roomId: b.room2 });
    const res = await move(id, localIso('2026-12-16', '11:00'));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('doctor_busy');
    const row = await getAppt(id);
    expect(row).toMatchObject({ status: 'confirmed', moveCount: 0 });
    expect(row.startsAt.toISOString()).toBe(localIso('2026-12-16', '09:00'));
  });

  it('шинэ цаг ням гараг бол татгалзана', async () => {
    const id = await book(ctx, b, localIso('2026-12-16', '09:00'));
    expect((await move(id, localIso('2026-12-20', '10:00'))).body.code).toBe('sunday');
  });

  it('2-24 цагийн хооронд зөвхөн ресепшнээр шилжүүлнэ', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '15:00'));
    const res = await move(id, localIso('2026-12-15', '10:00'));
    expect(res.body.code).toBe('reception_only');
  });

  it('өөрийнхөө хуучин цагтай давхацсан шинэ цаг руу шилжинэ', async () => {
    const id = await book(ctx, b, localIso('2026-12-16', '09:00'));
    expect((await move(id, localIso('2026-12-16', '09:15'))).status).toBe(200);
  });
});

describe('Ажилтан цуцлах, шилжүүлэх (дүрэм 4)', () => {
  it('ажилтан хэзээ ч шалтгаантайгаар цуцалж, ресепшнд "мэдэгдэх дуудлага" үүснэ', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '09:00'));
    const noReason = await ctx.as('reception').post(`/api/appointments/${id}/cancel`).send({});
    expect(noReason.status).toBe(400);
    const res = await ctx.as('reception').post(`/api/appointments/${id}/cancel`).send({ reason: 'Эмч өвчтэй' });
    expect(res.status).toBe(200);
    expect((await getAppt(id)).informNeeded).toBe(true);
    const mine = await ctx.as('patient').get('/api/me/appointments');
    expect(mine.body.appointments[0]).toMatchObject({ status: 'cancelled', changedByClinic: true });
  });

  it('ажилтан шалтгаантайгаар шилжүүлнэ, шинэ цагийг шалгана', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '09:00'));
    const bad = await ctx
      .as('reception')
      .post(`/api/appointments/${id}/move`)
      .send({ startsAt: localIso('2026-12-20', '10:00'), reason: 'Эмч завгүй' });
    expect(bad.body.code).toBe('sunday');
    const ok = await ctx
      .as('reception')
      .post(`/api/appointments/${id}/move`)
      .send({ startsAt: localIso('2026-12-15', '10:00'), reason: 'Эмч завгүй' });
    expect(ok.status).toBe(200);
    expect((await getAppt(id)).informNeeded).toBe(true);
  });

  it('эмч цуцлах эрхгүй', async () => {
    const id = await book(ctx, b, localIso('2026-12-15', '09:00'));
    expect((await ctx.as('doctor').post(`/api/appointments/${id}/cancel`).send({ reason: 'x' })).status).toBe(403);
  });
});

describe('Ирээгүй / хоцорч цуцалсан тэмдэглэгээ (дүрэм 4)', () => {
  async function markNoShow(date: string) {
    ctx.clock.current = new Date(localIso(date, '08:00'));
    const id = await book(ctx, b, localIso(date, '10:00'));
    ctx.clock.current = new Date(localIso(date, '11:00'));
    expect((await ctx.as('reception').post(`/api/appointments/${id}/no-show`)).status).toBe(200);
  }

  it('90 хоногт 3 удаа ирээгүй бол дараагийн онлайн хүсэлтийг ресепшнд тэмдэглэнэ', async () => {
    await markNoShow('2026-12-14');
    await markNoShow('2026-12-15');
    await markNoShow('2026-12-16');
    ctx.clock.current = new Date(localIso('2026-12-17', '08:00'));
    const id = await requestAsPatient(localIso('2026-12-18', '10:00'));
    expect((await getAppt(id)).needsReview).toBe(true);
  });

  it('2 удаа бол тэмдэглэхгүй', async () => {
    await markNoShow('2026-12-14');
    await markNoShow('2026-12-15');
    ctx.clock.current = new Date(localIso('2026-12-17', '08:00'));
    const id = await requestAsPatient(localIso('2026-12-18', '10:00'));
    expect((await getAppt(id)).needsReview).toBe(false);
  });
});

describe('Админ дүрмийн тоог өөрчилнө (дүрэм 4)', () => {
  it('freeHours=48 болгосны дараа 30 цагийн өмнө цуцлахад шалтгаан шаардана', async () => {
    const res = await ctx.as('admin').patch('/api/settings').send({ freeHours: 48, lockHours: 3, maxMoves: 1 });
    expect(res.status).toBe(200);
    const id = await book(ctx, b, localIso('2026-12-15', '14:00'));
    expect((await cancel(id)).body.code).toBe('reason_required');
  });

  it('ресепшн тохиргоо өөрчлөх эрхгүй', async () => {
    expect((await ctx.as('reception').patch('/api/settings').send({ freeHours: 1 })).status).toBe(403);
  });

  it('lockHours >= freeHours бол татгалзана', async () => {
    expect((await ctx.as('admin').patch('/api/settings').send({ freeHours: 5, lockHours: 5 })).status).toBe(400);
  });
});
