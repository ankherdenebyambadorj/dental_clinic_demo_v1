import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, doctorSchedules } from '../../db/schema';
import { AT_CLINIC, book, seedBasics, setClockPoint, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  // Monday 2026-12-14, 08:00 in Ulaanbaatar.
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

describe('Мэдэгдэл', () => {
  it('админ нийтэлж, хэн уншсаныг харна, чухлыг дээр нь тогтооно', async () => {
    const old = await ctx.as('admin').post('/api/announcements').send({ title: 'Хуучин', body: 'Эхний мэдэгдэл' });
    expect(old.status).toBe(201);
    const res = await ctx.as('admin').post('/api/announcements').send({ title: 'Хурал', body: 'Баасан 17:00-д хурал' });
    expect(res.status).toBe(201);
    const id = res.body.announcement.id;
    expect((await ctx.as('reception').post(`/api/announcements/${id}/read`).send({})).status).toBe(200);
    // Reading twice is fine.
    expect((await ctx.as('reception').post(`/api/announcements/${id}/read`).send({})).status).toBe(200);

    const forReception = await ctx.as('reception').get('/api/announcements');
    expect(forReception.body.items[0]).toMatchObject({ id, readByMe: true });
    expect(forReception.body.items[0].readers).toBeUndefined();
    const forAdmin = await ctx.as('admin').get('/api/announcements');
    expect(forAdmin.body.items[0].readers).toEqual([expect.objectContaining({ name: 'Туршилт reception' })]);

    expect(
      (await ctx.as('admin').post(`/api/announcements/${old.body.announcement.id}/pin`).send({ pinned: true })).status,
    ).toBe(200);
    const after = await ctx.as('doctor').get('/api/announcements');
    expect(after.body.items[0]).toMatchObject({ title: 'Хуучин', pinned: true, readByMe: false });
  });

  it('ресепшн мэдэгдэл нийтлэх, тогтоохыг татгалзана', async () => {
    expect((await ctx.as('reception').post('/api/announcements').send({ title: 'Би', body: 'Туршилт' })).status).toBe(
      403,
    );
    const res = await ctx.as('admin').post('/api/announcements').send({ title: 'Хурал', body: 'Туршилт' });
    const pin = await ctx
      .as('doctor')
      .post(`/api/announcements/${res.body.announcement.id}/pin`)
      .send({ pinned: true });
    expect(pin.status).toBe(403);
  });
});

describe('Нэрлэсэн ажилтанд хаягласан тэмдэглэл', () => {
  it('эмч ресепшнд өвчтөний тухай тэмдэглэл үлдээж, ресепшн уншина', async () => {
    const apptId = await book(ctx, b, localIso('2026-12-14', '10:00'));
    const res = await ctx
      .as('doctor')
      .post(`/api/patients/${b.patient1}/notes`)
      .send({ toStaffId: b.reception, body: 'Дараагийн долоо хоногт цаг өгөөрэй', appointmentId: apptId });
    expect(res.status).toBe(201);
    const inbox = await ctx.as('reception').get('/api/notes/inbox');
    expect(inbox.body.notes).toHaveLength(1);
    expect(inbox.body.notes[0]).toMatchObject({ patientName: 'Туршилт Бат', fromName: 'Туршилт doctor', readAt: null });
    expect((await ctx.as('reception').post(`/api/notes/${res.body.note.id}/read`).send({})).status).toBe(200);
    const list = await ctx.as('doctor').get(`/api/patients/${b.patient1}/notes`);
    expect(list.body.notes[0].readAt).not.toBeNull();
    // The audit holds ids only, never the text.
    const audit = await ctx.db.select().from(auditLog);
    expect(JSON.stringify(audit)).not.toContain('долоо хоногт');
  });

  it('өөр хүний тэмдэглэлийг уншсан гэж тэмдэглэхийг, өөр өвчтөний цагийг холбохыг татгалзана', async () => {
    await book(ctx, b, localIso('2026-12-14', '10:00'));
    const res = await ctx
      .as('doctor')
      .post(`/api/patients/${b.patient1}/notes`)
      .send({ toStaffId: b.reception, body: 'Туршилт' });
    expect(res.status).toBe(201);
    expect((await ctx.as('admin').post(`/api/notes/${res.body.note.id}/read`).send({})).status).toBe(403);
    const other = await book(ctx, b, localIso('2026-12-14', '11:00'), { patientId: b.patient2 });
    // A doctor without the patient on their schedule cannot write about them.
    const stranger = await ctx
      .as('doctor2')
      .post(`/api/patients/${b.patient1}/notes`)
      .send({ toStaffId: b.reception, body: 'Туршилт' });
    expect(stranger.status).toBe(403);
    const wrong = await ctx
      .as('reception')
      .post(`/api/patients/${b.patient1}/notes`)
      .send({ toStaffId: b.doctor, body: 'Туршилт', appointmentId: other });
    expect(wrong.status).toBe(400);
  });
});

describe('Чөлөө ба ээлж солих', () => {
  it('эмчийн чөлөөг админ зөвшөөрөхөд тэр өдрийн онлайн цаг хаагдана', async () => {
    const before = await ctx.api.get(
      `/api/public/free-slots?branchId=${b.branchId}&serviceId=${b.filling}&doctorId=${b.doctor}&date=2026-12-16`,
    );
    expect(before.body.slots.length).toBeGreaterThan(0);
    const req = await ctx
      .as('doctor')
      .post('/api/staff-requests')
      .send({ kind: 'leave', workDate: '2026-12-16', reason: 'Гэр бүлийн ажил' });
    expect(req.status).toBe(201);
    expect((await ctx.as('doctor').get('/api/staff-requests/mine')).body.requests).toHaveLength(1);
    const ok = await ctx.as('admin').post(`/api/staff-requests/${req.body.request.id}/decide`).send({ approve: true });
    expect(ok.status).toBe(200);
    const after = await ctx.api.get(
      `/api/public/free-slots?branchId=${b.branchId}&serviceId=${b.filling}&doctorId=${b.doctor}&date=2026-12-16`,
    );
    expect(after.body.slots).toEqual([]);
    const schedule = await ctx.as('doctor').get('/api/staff-schedule/mine');
    expect(schedule.body.days.find((d: { date: string }) => d.date === '2026-12-16')).toMatchObject({ off: true });
  });

  it('тэр өдөр захиалгатай эмчийн чөлөөг зөвшөөрөхгүй, ресепшн шийдэхийг татгалзана', async () => {
    await book(ctx, b, localIso('2026-12-16', '10:00'));
    const req = await ctx
      .as('doctor')
      .post('/api/staff-requests')
      .send({ kind: 'leave', workDate: '2026-12-16', reason: 'Гэр бүлийн ажил' });
    const byReception = await ctx
      .as('reception')
      .post(`/api/staff-requests/${req.body.request.id}/decide`)
      .send({ approve: true });
    expect(byReception.status).toBe(403);
    const res = await ctx.as('admin').post(`/api/staff-requests/${req.body.request.id}/decide`).send({ approve: true });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('has_appointments');
  });

  it('ээлж солиход эхний эмч чөлөөтэй, нөгөө эмч тэр цагаар ажиллана', async () => {
    const req = await ctx
      .as('doctor')
      .post('/api/staff-requests')
      .send({ kind: 'swap', workDate: '2026-12-16', swapStaffId: b.doctor2, reason: 'Сургалт' });
    expect(req.status).toBe(201);
    expect(
      (await ctx.as('admin').post(`/api/staff-requests/${req.body.request.id}/decide`).send({ approve: true })).status,
    ).toBe(200);
    const rows = await ctx.db.select().from(doctorSchedules);
    expect(rows.find((r) => r.doctorId === b.doctor)).toMatchObject({ isDayOff: true });
    expect(rows.find((r) => r.doctorId === b.doctor2)).toMatchObject({ isDayOff: false, startTime: '09:00:00' });
  });

  it('өнгөрсөн өдөр, өөртэйгөө солих, давхар хүсэлтийг татгалзана', async () => {
    const past = await ctx
      .as('doctor')
      .post('/api/staff-requests')
      .send({ kind: 'leave', workDate: '2026-12-10', reason: 'Туршилт' });
    expect(past.status).toBe(400);
    const self = await ctx
      .as('doctor')
      .post('/api/staff-requests')
      .send({ kind: 'swap', workDate: '2026-12-16', swapStaffId: b.doctor, reason: 'Туршилт' });
    expect(self.status).toBe(400);
    await ctx
      .as('reception')
      .post('/api/staff-requests')
      .send({ kind: 'leave', workDate: '2026-12-17', reason: 'Туршилт' });
    const twice = await ctx
      .as('reception')
      .post('/api/staff-requests')
      .send({ kind: 'leave', workDate: '2026-12-17', reason: 'Туршилт' });
    expect(twice.status).toBe(409);
  });
});

describe('Ирц: ирсэн, явсан', () => {
  it('нэг товчоор ирж, явж, админ сарын нийт цагийг харна', async () => {
    // Round 2: clocking needs a location at the clinic (see clock-geo-r2.db.test.ts).
    await setClockPoint(ctx, b.branchId);
    expect((await ctx.as('doctor').post('/api/clock/in').send(AT_CLINIC)).status).toBe(200);
    ctx.clock.current = new Date(localIso('2026-12-14', '17:30'));
    const out = await ctx.as('doctor').post('/api/clock/out').send(AT_CLINIC);
    expect(out.status).toBe(200);
    expect((await ctx.as('doctor').get('/api/clock')).body).toMatchObject({ open: null, todayMinutes: 570 });
    const summary = await ctx.as('admin').get('/api/time-entries/summary?month=2026-12');
    expect(summary.body.rows).toEqual([expect.objectContaining({ staffId: b.doctor, minutes: 570 })]);
  });

  it('давхар ирэх, ирээгүй байж явахыг, ресепшн сарын тайлан харахыг татгалзана', async () => {
    await setClockPoint(ctx, b.branchId);
    await ctx.as('reception').post('/api/clock/in').send(AT_CLINIC);
    expect((await ctx.as('reception').post('/api/clock/in').send(AT_CLINIC)).status).toBe(409);
    expect((await ctx.as('doctor').post('/api/clock/out').send(AT_CLINIC)).status).toBe(409);
    expect((await ctx.as('reception').get('/api/time-entries/summary?month=2026-12')).status).toBe(403);
  });
});

describe('Аудитын шүүлтүүр', () => {
  it('хэн, ямар үйлдэл, хэдэн өдрөөр шүүнэ', async () => {
    await book(ctx, b, localIso('2026-12-14', '10:00'));
    await ctx.as('admin').post('/api/announcements').send({ title: 'Хурал', body: 'Туршилт' });
    const byActor = await ctx.as('admin').get(`/api/audit?actorId=${b.reception}`);
    expect(byActor.body.entries.length).toBeGreaterThan(0);
    expect(byActor.body.entries.every((e: { actorId: string }) => e.actorId === b.reception)).toBe(true);
    const byAction = await ctx.as('admin').get('/api/audit?action=announcement');
    expect(byAction.body.entries.map((e: { action: string }) => e.action)).toEqual(['announcement.create']);
    // Audit rows get the database's real now(), not the test clock, so "tomorrow" comes from the real date.
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleDateString('en-CA', {
      timeZone: 'Asia/Ulaanbaatar',
    });
    const future = await ctx.as('admin').get(`/api/audit?from=${tomorrow}`);
    expect(future.status).toBe(200);
    expect(future.body.entries).toEqual([]);
    expect((await ctx.as('reception').get('/api/audit')).status).toBe(403);
  });
});

describe('Хүлээлгийн ТВ', () => {
  it('холбоосоор зөвхөн нэрийн эхний үсэг харуулж, цуцалсны дараа хаагдана', async () => {
    await book(ctx, b, localIso('2026-12-14', '10:00'));
    const res = await ctx.as('reception').post('/api/tv-links').send({ branchId: b.branchId, label: 'Хүлээлэг' });
    expect(res.status).toBe(201);
    const url: string = res.body.url;
    expect(url).toMatch(/^\/tv\/[A-Za-z0-9_-]{20,}$/);
    const token = url.split('/').pop();
    const queue = await ctx.api.get(`/api/public/tv/${token}`);
    expect(queue.status).toBe(200);
    expect(queue.body.items).toEqual([expect.objectContaining({ initials: 'Т.Б', time: '10:00' })]);
    expect(JSON.stringify(queue.body)).not.toContain('Туршилт Бат');
    expect(JSON.stringify(queue.body)).not.toContain('99110011');

    expect((await ctx.as('reception').post(`/api/tv-links/${res.body.link.id}/revoke`).send({})).status).toBe(200);
    expect((await ctx.api.get(`/api/public/tv/${token}`)).status).toBe(404);
  });

  it('эмч холбоос үүсгэхийг, буруу токеныг татгалзана', async () => {
    expect((await ctx.as('doctor').post('/api/tv-links').send({ branchId: b.branchId })).status).toBe(403);
    expect((await ctx.api.get('/api/public/tv/not-a-real-token-123456')).status).toBe(404);
  });
});
