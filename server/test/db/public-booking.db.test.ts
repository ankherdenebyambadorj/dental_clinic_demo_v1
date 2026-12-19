import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { branches, staff } from '../../db/schema';
import { seedBasics, WEEK_HOURS, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

let ip = 0;
function book(body: Record<string, unknown>) {
  return ctx.api
    .post('/api/public/bookings')
    .set('X-Forwarded-For', `10.1.0.${++ip}`)
    .send({ branchId: b.branchId, serviceId: b.filling, fullName: 'Онлайн Туршилт', phone: '88002200', ...body });
}
const freeSlots = (query: Record<string, string>) =>
  ctx.api.get('/api/public/free-slots').query({ branchId: b.branchId, serviceId: b.filling, ...query });

describe('Нийтийн захиалга: сул цаг', () => {
  it('сонгосон эмчийн сул цагийг өгч, захиалсан цагийг хасна', async () => {
    const before = await freeSlots({ doctorId: b.doctor, date: '2026-12-15' });
    expect(before.status).toBe(200);
    expect(before.body.slots[0]).toEqual({ startsAt: localIso('2026-12-15', '09:00'), time: '09:00' });
    expect((await book({ doctorId: b.doctor, startsAt: localIso('2026-12-15', '10:00') })).status).toBe(201);
    const after = await freeSlots({ doctorId: b.doctor, date: '2026-12-15' });
    const times = after.body.slots.map((s: { time: string }) => s.time);
    expect(times).not.toContain('10:00');
    expect(times).not.toContain('09:45');
    expect(times).toContain('10:30');
  });

  it('"Аль ч эмч" үед нэг эмч завгүй ч нөгөө эмч сул бол цаг үлдэнэ', async () => {
    await book({ doctorId: b.doctor, startsAt: localIso('2026-12-15', '10:00') });
    const res = await freeSlots({ date: '2026-12-15' });
    expect(res.body.slots.map((s: { time: string }) => s.time)).toContain('10:00');
  });

  it('буруу огноо болон хэт хол огноог татгалзана', async () => {
    expect((await freeSlots({ date: 'маргааш' })).status).toBe(400);
    const far = await freeSlots({ date: '2027-06-01' });
    expect(far.status).toBe(400);
    expect(far.body.code).toBe('date_too_far');
  });

  it('өөр салбарын эмчийн цагийг харуулахгүй', async () => {
    const [other] = await ctx.db.insert(branches).values({ name: 'Зүүн салбар', openingHours: WEEK_HOURS }).returning();
    const [doc] = await ctx.db
      .insert(staff)
      .values({ email: 'east@example.com', role: 'doctor', branchId: other.id, fullName: 'Зүүн Эмч' })
      .returning();
    const res = await freeSlots({ doctorId: doc.id, date: '2026-12-15' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('invalid_doctor');
  });
});

describe('Нийтийн захиалга: илгээх', () => {
  it('нэг цагт зэрэг ирсэн хоёр хүсэлтээс яг нэг нь амжилттай болно', async () => {
    const startsAt = localIso('2026-12-15', '11:00');
    const [r1, r2] = await Promise.all([
      book({ doctorId: b.doctor, startsAt, phone: '88003301' }),
      book({ doctorId: b.doctor, startsAt, phone: '88003302' }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
    const loser = r1.status === 409 ? r1 : r2;
    expect(loser.body.code).toBe('slot_taken');
    expect(loser.body.message).toMatch(/өөр цаг сонгоно уу/i);
  });

  it('"Аль ч эмч" үед зэрэг ирсэн хоёр хүсэлтийг хоёр эмчид хуваарилна', async () => {
    const startsAt = localIso('2026-12-15', '11:00');
    const [r1, r2] = await Promise.all([book({ startsAt, phone: '88003311' }), book({ startsAt, phone: '88003312' })]);
    expect([r1.status, r2.status]).toEqual([201, 201]);
  });

  it('өөр салбарын эмчийг татгалзана', async () => {
    const [other] = await ctx.db.insert(branches).values({ name: 'Зүүн', openingHours: WEEK_HOURS }).returning();
    const [doc] = await ctx.db
      .insert(staff)
      .values({ email: 'east2@example.com', role: 'doctor', branchId: other.id, fullName: 'Зүүн Эмч' })
      .returning();
    const res = await book({ doctorId: doc.id, startsAt: localIso('2026-12-15', '10:00') });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('invalid_doctor');
  });

  it('нэр 2-оос цөөн тэмдэгттэй бол татгалзана, 2 тэмдэгт бол зөвшөөрнө', async () => {
    const short = await book({ fullName: ' Б ', startsAt: localIso('2026-12-15', '10:00') });
    expect(short.status).toBe(400);
    expect(short.body.message).toMatch(/2/);
    expect((await book({ fullName: 'Бо', startsAt: localIso('2026-12-15', '10:00') })).status).toBe(201);
  });

  it('утас бүртгэлтэй эсэхийг хариунаас мэдэх боломжгүй', async () => {
    // 99110011 belongs to a seeded patient, 88004401 does not.
    const known = await book({ phone: '99110011', fullName: 'Туршилт Бат', startsAt: localIso('2026-12-15', '10:00') });
    const unknown = await book({ phone: '88004401', startsAt: localIso('2026-12-15', '10:00') });
    expect(known.status).toBe(201);
    expect(unknown.status).toBe(201);
    expect(Object.keys(known.body.appointment).sort()).toEqual(['id', 'startsAt', 'status']);
    expect(Object.keys(unknown.body.appointment).sort()).toEqual(['id', 'startsAt', 'status']);
  });

  it('ресепшн шинэ захиалгыг баталгаажсан төлөвтэй тэр даруй харна', async () => {
    const res = await book({ startsAt: localIso('2026-12-15', '10:00') });
    const list = await ctx.as('reception').get('/api/appointments').query({ date: '2026-12-15' });
    expect(list.status).toBe(200);
    const found = list.body.appointments.find((a: { id: string }) => a.id === res.body.appointment.id);
    expect(found.status).toBe('confirmed');
  });
});

describe('Нийтийн захиалга: эмнэлгийн мэдээлэл', () => {
  it('салбарын дугаар, утас, эмчийн зургийг өгнө', async () => {
    await ctx.db.update(staff).set({ photoPath: 'doctors/a.jpg' });
    const options = await ctx.api.get('/api/public/booking-options');
    expect(options.body.branches[0]).toMatchObject({ id: b.branchId, phone: '77001133' });
    expect(options.body.doctors[0].photoUrl).toBe('/fake-storage/branding/doctors/a.jpg');
    expect(options.body.doctors[0]).not.toHaveProperty('email');
  });
});
