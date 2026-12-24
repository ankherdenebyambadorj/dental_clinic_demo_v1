import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

/**
 * Round 5: the «Захиалга» schedule. Each doctor's working hours per day (off days, holidays and
 * leave marked) with their appointments. Admin and reception see every doctor; a doctor only
 * themselves, enforced by the server.
 */
const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  // Monday 2026.12.14, 08:00 in Ulaanbaatar.
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

type Day = {
  date: string;
  hours: [string, string] | null;
  off: 'dayOff' | 'holiday' | 'leave' | null;
  holiday: string | null;
  leaveRequest: 'pending' | null;
  appointments: { id: string; startsAt: string; status: string; patientName: string; serviceName: string }[];
};
type Calendar = { doctors: { id: string; fullName: string; days: Day[] }[] };

const calendar = async (role: 'admin' | 'reception' | 'doctor' | 'doctor2', query: string) =>
  ctx.as(role).get(`/api/appointments/calendar?${query}`);
const daysOf = (body: Calendar, doctorId: string) => body.doctors.find((d) => d.id === doctorId)?.days ?? [];

describe('Захиалгын хуваарь: ажлын цаг', () => {
  it('админ бүх эмчийн 7 хоногийн ажлын цагийг харна; ням гараг амралт', async () => {
    const res = await calendar('admin', 'from=2026-12-14&days=7');
    expect(res.status).toBe(200);
    const body = res.body as Calendar;
    expect(body.doctors.map((d) => d.id).sort()).toEqual([b.doctor, b.doctor2].sort());
    const week = daysOf(body, b.doctor);
    expect(week.map((d) => d.date)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
    expect(week[0]).toMatchObject({ hours: ['09:00', '18:00'], off: null });
    expect(week[6]).toMatchObject({ hours: null, off: 'dayOff' });
  });

  it('эмчийн долоо хоногийн цаг, баяр, батлагдсан чөлөө, хүлээгдэж буй хүсэлтийг тэмдэглэнэ', async () => {
    // doctor2 works Monday 10–14 only.
    const hours = await ctx
      .as('admin')
      .put(`/api/team/doctors/${b.doctor2}/hours`)
      .send({ workHours: { mon: ['10:00', '14:00'] } });
    expect(hours.status).toBe(200);
    await ctx.as('admin').post('/api/holidays').send({ day: '2026-12-16', name: 'Туршилтын баяр' });
    const leave = await ctx
      .as('doctor')
      .post('/api/staff-requests')
      .send({ kind: 'leave', workDate: '2026-12-17', reason: 'Эмнэлэгт үзүүлнэ' });
    expect(leave.status).toBe(201);
    const decided = await ctx
      .as('admin')
      .post(`/api/staff-requests/${leave.body.request.id}/decide`)
      .send({ approve: true });
    expect(decided.status).toBe(200);
    const pending = await ctx
      .as('doctor')
      .post('/api/staff-requests')
      .send({ kind: 'leave', workDate: '2026-12-18', reason: 'Хүлээгдэж буй' });
    expect(pending.status).toBe(201);

    const body = (await calendar('admin', 'from=2026-12-14&days=6')).body as Calendar;
    const one = daysOf(body, b.doctor);
    expect(one[2]).toMatchObject({ off: 'holiday', holiday: 'Туршилтын баяр', hours: null });
    expect(one[3]).toMatchObject({ off: 'leave', hours: null });
    expect(one[4]).toMatchObject({ off: null, hours: ['09:00', '18:00'], leaveRequest: 'pending' });
    const two = daysOf(body, b.doctor2);
    expect(two[0]).toMatchObject({ hours: ['10:00', '14:00'], off: null });
    expect(two[1]).toMatchObject({ hours: null, off: 'dayOff' });
  });

  it('өдөр бүрийн захиалгыг эмчээр нь ялгаж өгнө', async () => {
    const first = await book(ctx, b, localIso('2026-12-15', '10:00'));
    await book(ctx, b, localIso('2026-12-15', '11:00'), { doctorId: b.doctor2, roomId: b.room2 });
    const body = (await calendar('reception', 'from=2026-12-15&days=1')).body as Calendar;
    expect(daysOf(body, b.doctor)[0].appointments.map((a) => a.id)).toEqual([first]);
    expect(daysOf(body, b.doctor2)[0].appointments).toHaveLength(1);
    expect(daysOf(body, b.doctor)[0].appointments[0]).toMatchObject({
      status: 'confirmed',
      serviceName: expect.any(String),
    });
  });
});

describe('Захиалгын хуваарь: эрх', () => {
  it('ресепшн бүх эмчийг, тодорхой эмчийг ч харна', async () => {
    const all = await calendar('reception', 'from=2026-12-14&days=1');
    expect(all.status).toBe(200);
    expect((all.body as Calendar).doctors).toHaveLength(2);
    const one = await calendar('reception', `from=2026-12-14&days=31&doctorId=${b.doctor2}`);
    expect(one.status).toBe(200);
    expect((one.body as Calendar).doctors.map((d) => d.id)).toEqual([b.doctor2]);
    expect(daysOf(one.body as Calendar, b.doctor2)).toHaveLength(31);
  });

  it('эмч зөвхөн өөрийгөө харна: өөр эмчийн хуваарь татгалзана', async () => {
    await book(ctx, b, localIso('2026-12-15', '11:00'), { doctorId: b.doctor2, roomId: b.room2 });
    const own = await calendar('doctor', 'from=2026-12-15&days=1');
    expect(own.status).toBe(200);
    expect((own.body as Calendar).doctors.map((d) => d.id)).toEqual([b.doctor]);
    expect(daysOf(own.body as Calendar, b.doctor)[0].appointments).toEqual([]);

    const other = await calendar('doctor', `from=2026-12-15&days=1&doctorId=${b.doctor2}`);
    expect(other.status).toBe(403);
    expect(other.body).toMatchObject({ code: 'forbidden', message: expect.any(String) });
  });

  it('буруу хугацаа, нэвтрээгүй хүсэлтийг татгалзана', async () => {
    expect((await calendar('admin', 'from=2026-12-14&days=0')).status).toBe(400);
    expect((await calendar('admin', 'from=2026-12-14&days=43')).status).toBe(400);
    expect((await calendar('admin', 'from=14.12.2026&days=7')).status).toBe(400);
    expect((await ctx.api.get('/api/appointments/calendar?from=2026-12-14&days=7')).status).toBe(401);
  });
});
