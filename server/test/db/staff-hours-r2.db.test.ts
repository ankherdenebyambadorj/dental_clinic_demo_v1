import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog } from '../../db/schema';
import { seedBasics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());

const WEEKDAYS_9_18 = {
  mon: ['09:00', '18:00'],
  tue: ['09:00', '18:00'],
  wed: ['09:00', '18:00'],
  thu: ['09:00', '18:00'],
  fri: ['09:00', '14:00'],
};
type Day = { date: string; off: boolean; hours: [string, string] | null };
const day = (days: Day[], date: string) => days.find((d) => d.date === date);

beforeEach(async () => {
  await resetDb(ctx.db);
  // Monday 2026-12-14, 08:00 in Ulaanbaatar.
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  await seedBasics(ctx);
});

describe('Админ, ресепшний ажлын цаг (R2.10)', () => {
  it('анх нэвтрэхэд ажлын цаг асуухыг /me мэдэгдэнэ, эмчид асуухгүй', async () => {
    const admin = await ctx.as('admin').get('/api/me');
    expect(admin.body.staff).toMatchObject({ workHours: {}, needsWorkHours: true });
    const doctor = await ctx.as('doctor').get('/api/me');
    expect(doctor.body.staff.needsWorkHours).toBe(false);
  });

  it('админ ажлын өдөр, цагаа хадгалбал хуваарьт «ажиллана», бусад өдөр «Амралт»', async () => {
    const before = await ctx.as('admin').get('/api/staff-schedule/mine');
    expect(day(before.body.days, '2026-12-14')).toMatchObject({ off: true, hours: null });

    const res = await ctx.as('admin').put('/api/me/work-hours').send({ workHours: WEEKDAYS_9_18 });
    expect(res.status).toBe(200);
    expect(res.body.workHours).toEqual(WEEKDAYS_9_18);

    const me = await ctx.as('admin').get('/api/me');
    expect(me.body.staff.needsWorkHours).toBe(false);

    const after = await ctx.as('admin').get('/api/staff-schedule/mine');
    expect(day(after.body.days, '2026-12-14')).toMatchObject({ off: false, hours: ['09:00', '18:00'] });
    expect(day(after.body.days, '2026-12-18')).toMatchObject({ off: false, hours: ['09:00', '14:00'] });
    expect(day(after.body.days, '2026-12-19')).toMatchObject({ off: true, hours: null });
    expect(day(after.body.days, '2026-12-20')).toMatchObject({ off: true, hours: null });

    const audit = await ctx.db.select().from(auditLog);
    expect(audit.map((a) => a.action)).toContain('staff.work_hours_set');
  });

  it('ресепшн өөрийн цагийг тохируулбал салбарын цагийг биш өөрийнхөө цагийг харна', async () => {
    const own = { sat: ['10:00', '16:00'] };
    expect((await ctx.as('reception').put('/api/me/work-hours').send({ workHours: own })).status).toBe(200);
    const res = await ctx.as('reception').get('/api/staff-schedule/mine');
    expect(day(res.body.days, '2026-12-14')).toMatchObject({ off: true });
    expect(day(res.body.days, '2026-12-19')).toMatchObject({ off: false, hours: ['10:00', '16:00'] });
  });

  it('зөвшөөрсөн чөлөөний өдөр ажлын цагтай ч «Амралт» хэвээр', async () => {
    await ctx.as('reception').put('/api/me/work-hours').send({ workHours: WEEKDAYS_9_18 });
    const req = await ctx
      .as('reception')
      .post('/api/staff-requests')
      .send({ kind: 'leave', workDate: '2026-12-16', reason: 'Гэр бүлийн ажил' });
    await ctx.as('admin').post(`/api/staff-requests/${req.body.request.id}/decide`).send({ approve: true });
    const res = await ctx.as('reception').get('/api/staff-schedule/mine');
    expect(day(res.body.days, '2026-12-16')).toMatchObject({ off: true, hours: null });
  });

  it('нэг ч өдөр сонгоогүй, эсвэл эхлэх цаг дуусахаас хойш бол татгалзана', async () => {
    const none = await ctx.as('admin').put('/api/me/work-hours').send({ workHours: {} });
    expect(none.status).toBe(400);
    expect(none.body.message).toMatch(/нэг өдр/);
    const reversed = await ctx
      .as('admin')
      .put('/api/me/work-hours')
      .send({ workHours: { mon: ['18:00', '09:00'] } });
    expect(reversed.status).toBe(400);
  });

  it('эмч өөрийн цагийг энд өөрчлөхгүй: захиалгад нөлөөлөх тул админ тохируулна', async () => {
    const res = await ctx.as('doctor').put('/api/me/work-hours').send({ workHours: WEEKDAYS_9_18 });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('doctor_hours_by_admin');
  });
});
