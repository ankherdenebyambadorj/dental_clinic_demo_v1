import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, fileAccessLog, staff, visits } from '../../db/schema';
import { book, linkedPatient, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

describe('Ажилтныг идэвхгүй болгох', () => {
  it('идэвхгүй болгоход нэвтрэлтийн сешн хаагдаж, дахин идэвхжүүлэхэд сэргэнэ', async () => {
    const [row] = await ctx.db.select().from(staff).where(eq(staff.id, b.doctor2));
    expect((await ctx.as('admin').post(`/api/team/staff/${b.doctor2}/deactivate`)).body.sessionsRevoked).toBe(true);
    expect(ctx.sessions.revoked.has(row.authUserId ?? '')).toBe(true);
    const back = await ctx.as('admin').patch(`/api/team/staff/${b.doctor2}`).send({ active: true });
    expect(back.status).toBe(200);
    expect(ctx.sessions.revoked.has(row.authUserId ?? '')).toBe(false);
  });

  it('сешн хаах үйлчилгээ ажиллахгүй байсан ч эрх хаагдана, хариунд тэмдэглэнэ', async () => {
    ctx.sessions.failNext = true;
    const res = await ctx.as('admin').post(`/api/team/staff/${b.doctor2}/deactivate`);
    expect(res.status).toBe(200);
    expect(res.body.sessionsRevoked).toBe(false);
    expect((await ctx.as('doctor2').get('/api/badges')).status).toBe(403);
  });

  it('засах цонхоор идэвхгүй болгоход ч сешн хаагдана; ресепшн хааж чадахгүй', async () => {
    const [row] = await ctx.db.select().from(staff).where(eq(staff.id, b.doctor));
    expect((await ctx.as('reception').patch(`/api/team/staff/${b.doctor}`).send({ active: false })).status).toBe(403);
    expect(ctx.sessions.revoked.has(row.authUserId ?? '')).toBe(false);
    await ctx.as('admin').patch(`/api/team/staff/${b.doctor}`).send({ active: false });
    expect(ctx.sessions.revoked.has(row.authUserId ?? '')).toBe(true);
  });

  it('нэг товчоор идэвхгүй болгоход эрх нь тэр даруй хаагдаж, түүх үлдэнэ', async () => {
    await book(ctx, b, localIso('2026-12-15', '10:00'), { doctorId: b.doctor2 });
    expect((await ctx.as('doctor2').get('/api/badges')).status).toBe(200);
    const res = await ctx.as('admin').post(`/api/team/staff/${b.doctor2}/deactivate`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ staff: { active: false }, futureAppointments: 1 });
    const next = await ctx.as('doctor2').get('/api/badges');
    expect(next.status).toBe(403);
    expect(next.body.code).toBe('not_staff');
    const [row] = await ctx.db.select().from(staff).where(eq(staff.id, b.doctor2));
    expect(row.deactivatedBy).toBe(b.admin);
    const audits = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'staff.deactivate'));
    expect(audits).toHaveLength(1);
  });

  it('өөрийгөө идэвхгүй болгохгүй; ресепшн хэнийг ч идэвхгүй болгохгүй', async () => {
    expect((await ctx.as('admin').post(`/api/team/staff/${b.admin}/deactivate`)).status).toBe(400);
    expect((await ctx.as('reception').post(`/api/team/staff/${b.doctor}/deactivate`)).status).toBe(403);
  });
});

describe('Facebook, Instagram, ажиллах цаг тохиргоонд', () => {
  it('админ хадгалсныг вэбсайт уншина', async () => {
    const hours = { mon: ['09:00', '18:00'], sat: ['10:00', '14:00'] };
    const res = await ctx.as('admin').patch('/api/settings').send({
      facebookUrl: 'https://facebook.com/test-clinic',
      instagramUrl: 'https://instagram.com/test-clinic',
      openingHours: hours,
    });
    expect(res.status).toBe(200);
    const pub = await ctx.api.get('/api/public/clinic');
    expect(pub.body).toMatchObject({
      facebookUrl: 'https://facebook.com/test-clinic',
      instagramUrl: 'https://instagram.com/test-clinic',
      hours,
    });
  });

  it('https биш холбоос, буруу цагийг татгалзана', async () => {
    expect((await ctx.as('admin').patch('/api/settings').send({ facebookUrl: 'http://fb.com/x' })).status).toBe(400);
    const bad = await ctx
      .as('admin')
      .patch('/api/settings')
      .send({ openingHours: { mon: ['18:00', '09:00'] } });
    expect(bad.status).toBe(400);
  });
});

describe('Нийтийн амралтын өдөр', () => {
  it('админ нэг үйлдлээр бүх салбар, эмчид хаахад захиалга татгалзана', async () => {
    await book(ctx, b, localIso('2026-12-16', '10:00'));
    const res = await ctx.as('admin').post('/api/holidays').send({ day: '2026-12-16', name: 'Туршилтын баяр' });
    expect(res.status).toBe(201);
    expect(res.body.affectedAppointments).toBe(1);
    const staffBooking = await ctx
      .as('reception')
      .post('/api/appointments')
      .send({
        patientId: b.patient2,
        doctorId: b.doctor2,
        roomId: b.room2,
        serviceId: b.filling,
        startsAt: localIso('2026-12-16', '12:00'),
      });
    expect(staffBooking.status).toBe(400);
    expect(staffBooking.body.code).toBe('holiday');
    const slots = await ctx.api.get(
      `/api/public/free-slots?branchId=${b.branchId}&serviceId=${b.filling}&date=2026-12-16`,
    );
    expect(slots.body.slots).toEqual([]);
    const online = await ctx.api.post('/api/public/bookings').send({
      branchId: b.branchId,
      serviceId: b.filling,
      startsAt: localIso('2026-12-16', '12:00'),
      fullName: 'Онлайн Туршилт',
      phone: '88001100',
    });
    expect(online.status).toBe(400);
    expect(online.body.code).toBe('holiday');
  });

  it('амралтын өдрийг устгавал дахин захиалж болно; давхар өдөр, ресепшнийг татгалзана', async () => {
    await ctx.as('admin').post('/api/holidays').send({ day: '2026-12-16', name: 'Баяр' });
    expect((await ctx.as('admin').post('/api/holidays').send({ day: '2026-12-16', name: 'Дахин' })).status).toBe(409);
    expect((await ctx.as('reception').post('/api/holidays').send({ day: '2026-12-17', name: 'X' })).status).toBe(403);
    expect((await ctx.as('admin').delete('/api/holidays/2026-12-16')).status).toBe(200);
    await book(ctx, b, localIso('2026-12-16', '10:00'));
  });
});

describe('Захиалгын дүрэм "хэзээнээс хүчинтэй"', () => {
  const rules = { freeHours: 48, lockHours: 4, maxMoves: 1, noShowLimit: 3, noShowWindowDays: 90 };

  it('ирээдүйн огноотой дүрэм тэр өдрөөс хүчинтэй болж, өвчтөнд мэдэгдэл харагдана', async () => {
    await linkedPatient(ctx, 'patient', b.patient1);
    const res = await ctx
      .as('admin')
      .post('/api/booking-rules')
      .send({ ...rules, effectiveFrom: '2026-12-20' });
    expect(res.status).toBe(201);
    const before = await ctx.as('patient').get('/api/me/rules');
    expect(before.body.freeHours).toBe(24);
    expect(before.body.notice).toMatchObject({ effectiveFrom: '2026-12-20', upcoming: true });
    ctx.clock.current = new Date(localIso('2026-12-20', '09:00'));
    const after = await ctx.as('patient').get('/api/me/rules');
    expect(after.body).toMatchObject({ freeHours: 48, maxMoves: 1 });
    expect(after.body.notice).toMatchObject({ effectiveFrom: '2026-12-20', upcoming: false });
    expect((await ctx.as('admin').get('/api/settings')).body.settings.freeHours).toBe(48);
  });

  it('өнгөрсөн огноо, буруу утгыг татгалзана; ресепшн дүрэм солихгүй', async () => {
    expect(
      (
        await ctx
          .as('admin')
          .post('/api/booking-rules')
          .send({ ...rules, effectiveFrom: '2026-12-01' })
      ).status,
    ).toBe(400);
    const bad = await ctx
      .as('admin')
      .post('/api/booking-rules')
      .send({ ...rules, lockHours: 48, effectiveFrom: '2026-12-20' });
    expect(bad.status).toBe(400);
    expect(
      (
        await ctx
          .as('reception')
          .post('/api/booking-rules')
          .send({ ...rules, effectiveFrom: '2026-12-20' })
      ).status,
    ).toBe(403);
  });

  it('хүчинтэй болоогүй дүрмийг цуцалбал хэрэгжихгүй', async () => {
    const res = await ctx
      .as('admin')
      .post('/api/booking-rules')
      .send({ ...rules, effectiveFrom: '2026-12-20' });
    expect((await ctx.as('admin').delete(`/api/booking-rules/${res.body.change.id}`)).status).toBe(200);
    ctx.clock.current = new Date(localIso('2026-12-21', '09:00'));
    expect((await ctx.as('admin').get('/api/settings')).body.settings.freeHours).toBe(24);
  });
});

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

describe('Нэг үзлэгийн бүх файлыг нэг товчоор нээх', () => {
  it('үзлэгт хавсаргасан файлуудын холбоосыг нэг дор өгч, нээлт бүрийг бүртгэнэ', async () => {
    const apptId = await book(ctx, b, localIso('2026-12-14', '10:00'));
    const [visit] = await ctx.db
      .insert(visits)
      .values({ appointmentId: apptId, patientId: b.patient1, doctorId: b.doctor })
      .returning();
    for (const name of ['a.png', 'b.png']) {
      const up = await ctx
        .as('doctor')
        .post(`/api/patients/${b.patient1}/files`)
        .field('visitId', visit.id)
        .attach('file', PNG, name);
      expect(up.status).toBe(201);
    }
    await ctx.as('doctor').post(`/api/patients/${b.patient1}/files`).attach('file', PNG, 'other.png');
    const res = await ctx.as('doctor').get(`/api/visits/${visit.id}/files/open`);
    expect(res.status).toBe(200);
    expect(res.body.files).toHaveLength(2);
    expect(res.body.files[0].url).toBeTruthy();
    expect(await ctx.db.select().from(fileAccessLog)).toHaveLength(2);
  });

  it('өөр өвчтөний үзлэгт файл хавсаргахыг татгалзана', async () => {
    const apptId = await book(ctx, b, localIso('2026-12-14', '10:00'));
    const [visit] = await ctx.db
      .insert(visits)
      .values({ appointmentId: apptId, patientId: b.patient1, doctorId: b.doctor })
      .returning();
    const res = await ctx
      .as('reception')
      .post(`/api/patients/${b.patient2}/files`)
      .field('visitId', visit.id)
      .attach('file', PNG, 'x.png');
    expect(res.status).toBe(400);
  });
});

describe('Аудитын бүртгэл: чухал үйлдлийг тодруулна', () => {
  it('админ аудитыг харна, буцаалт ба эрхийн өөрчлөлт "чухал" гэж тэмдэглэгдэнэ', async () => {
    await ctx.as('admin').patch(`/api/team/staff/${b.reception}`).send({ role: 'doctor' });
    await ctx.as('admin').patch(`/api/services/${b.filling}`).send({ minutes: 40 });
    const res = await ctx.as('admin').get('/api/audit');
    expect(res.status).toBe(200);
    const byAction = Object.fromEntries(
      res.body.entries.map((e: { action: string; important: boolean }) => [e.action, e.important]),
    );
    expect(byAction).toMatchObject({ 'staff.update': true, 'service.update': false });
    expect(res.body.entries[0].actorName).toBe('Туршилт admin');
  });

  it('ресепшн, эмч аудитыг харахгүй', async () => {
    expect((await ctx.as('reception').get('/api/audit')).status).toBe(403);
    expect((await ctx.as('doctor').get('/api/audit')).status).toBe(403);
  });
});
