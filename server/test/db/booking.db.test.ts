import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { doctorSchedules } from '../../db/schema';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;
beforeEach(async () => {
  await resetDb(ctx.db);
  b = await seedBasics(ctx);
});

function create(startsAt: string, extra: Record<string, string> = {}, token = 'reception') {
  return ctx
    .as(token)
    .post('/api/appointments')
    .send({ patientId: b.patient1, doctorId: b.doctor, roomId: b.room1, serviceId: b.filling, startsAt, ...extra });
}

describe('Цаг захиалга: цаг (дүрэм 1)', () => {
  it('ажлын цагт ресепшн захиалга үүсгэнэ', async () => {
    const res = await create(localIso('2026-12-15', '10:00'));
    expect(res.status).toBe(201);
    expect(res.body.appointment).toMatchObject({ status: 'confirmed', source: 'staff' });
    expect(res.body.appointment.endsAt).toBe(localIso('2026-12-15', '10:30'));
  });

  it('өнгөрсөн цагийг татгалзана', async () => {
    const res = await create(localIso('2026-12-14', '07:00'));
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('in_past');
    expect(res.body.message).toMatch(/Өнгөрсөн/);
  });

  it('ням гарагт татгалзана', async () => {
    const res = await create(localIso('2026-12-20', '10:00'));
    expect(res.body.code).toBe('sunday');
  });

  it('ажлын цагаас гадуур татгалзана', async () => {
    expect((await create(localIso('2026-12-15', '17:45'))).body.code).toBe('outside_hours');
    expect((await create(localIso('2026-12-19', '15:00'))).body.code).toBe('outside_hours');
  });

  it('эмчийн амралтын өдөр татгалзана', async () => {
    await ctx.db.insert(doctorSchedules).values({ doctorId: b.doctor, workDate: '2026-12-15', isDayOff: true });
    const res = await create(localIso('2026-12-15', '10:00'));
    expect(res.body.code).toBe('doctor_day_off');
    expect((await create(localIso('2026-12-15', '10:00'), { doctorId: b.doctor2 })).status).toBe(201);
  });

  it('эмч ресепшний захиалга үүсгэх эрхгүй', async () => {
    const res = await create(localIso('2026-12-15', '10:00'), {}, 'doctor');
    expect(res.status).toBe(403);
  });
});

describe('Цаг захиалга: давхцал (дүрэм 1)', () => {
  beforeEach(async () => {
    await book(ctx, b, localIso('2026-12-15', '10:00'));
  });

  it('нэг эмчид давхцахгүй', async () => {
    const res = await create(localIso('2026-12-15', '10:15'), { patientId: b.patient2, roomId: b.room2 });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('doctor_busy');
  });

  it('нэг өрөөнд давхцахгүй', async () => {
    const res = await create(localIso('2026-12-15', '10:15'), { patientId: b.patient2, doctorId: b.doctor2 });
    expect(res.body.code).toBe('room_busy');
  });

  it('нэг өвчтөнд давхцахгүй', async () => {
    const res = await create(localIso('2026-12-15', '10:15'), { doctorId: b.doctor2, roomId: b.room2 });
    expect(res.body.code).toBe('patient_busy');
  });

  it('залгаа цаг давхцалд тооцогдохгүй', async () => {
    expect((await create(localIso('2026-12-15', '10:30'))).status).toBe(201);
  });

  it('цуцлагдсан цаг саад болохгүй', async () => {
    const list = await ctx.as('reception').get('/api/appointments?date=2026-12-15');
    const id = list.body.appointments[0].id;
    await ctx.as('reception').post(`/api/appointments/${id}/cancel`).send({ reason: 'Өвчтөн утсаар цуцалсан' });
    expect((await create(localIso('2026-12-15', '10:00'))).status).toBe(201);
  });

  it('өгөгдлийн сангийн exclusion constraint шууд оруулгыг ч хориглоно', async () => {
    const insert = ctx.db.execute(sql`
      insert into appointments (branch_id, room_id, doctor_id, patient_id, service_id, starts_at, ends_at, status, source)
      values (${b.branchId}, ${b.room2}, ${b.doctor}, ${b.patient2}, ${b.filling},
              ${localIso('2026-12-15', '10:10')}, ${localIso('2026-12-15', '10:40')}, 'requested', 'staff')`);
    await expect(insert).rejects.toThrow();
  });
});

describe('Эмч зөвхөн өөрийн хуваарийг харна', () => {
  it('эмч өөрийн цагийг харж, бусдыхыг харахгүй', async () => {
    await book(ctx, b, localIso('2026-12-15', '10:00'));
    await book(ctx, b, localIso('2026-12-15', '11:00'), { doctorId: b.doctor2, patientId: b.patient2 });
    const mine = await ctx.as('doctor').get('/api/appointments?date=2026-12-15');
    expect(mine.body.appointments).toHaveLength(1);
    const all = await ctx.as('reception').get('/api/appointments?date=2026-12-15');
    expect(all.body.appointments).toHaveLength(2);
  });

  it('эмч өөрийн биш өвчтөний картыг нээхгүй', async () => {
    await book(ctx, b, localIso('2026-12-15', '11:00'), { doctorId: b.doctor2, patientId: b.patient2 });
    expect((await ctx.as('doctor').get(`/api/patients/${b.patient2}`)).status).toBe(403);
    expect((await ctx.as('doctor2').get(`/api/patients/${b.patient2}`)).status).toBe(200);
  });
});
