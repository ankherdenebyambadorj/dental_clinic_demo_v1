import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;
let soon: string;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
  soon = await book(ctx, b, localIso('2026-12-14', '10:00'));
  // 23 minutes after 09:52: outside the 10-minute lead, inside the 30-minute one.
  await book(ctx, b, localIso('2026-12-14', '10:15'), { patientId: b.patient2, doctorId: b.doctor2, roomId: b.room2 });
  ctx.clock.current = new Date(localIso('2026-12-14', '09:52'));
});

const reminders = (token = 'reception', query = '') => ctx.as(token).get(`/api/reminders${query}`);

describe('Дуудлагын сануулга (дүрэм 5)', () => {
  it('ресепшн 10 минутын дотор эхлэх цагийг харна', async () => {
    const res = await reminders();
    expect(res.status).toBe(200);
    expect(res.body.calls.map((c: { id: string }) => c.id)).toEqual([soon]);
    expect(res.body.leadMinutes).toBe(10);
  });

  it('30 минут сонговол илүүг харна, 20 гэвэл татгалзана', async () => {
    expect((await reminders('reception', '?lead=30')).body.calls).toHaveLength(2);
    expect((await reminders('reception', '?lead=20')).status).toBe(400);
  });

  it('админ, эмч дуудлагын сануулга авахгүй', async () => {
    expect((await reminders('admin')).status).toBe(403);
    expect((await reminders('doctor')).status).toBe(403);
  });

  it('залгасан гэж тэмдэглэвэл алга болно', async () => {
    expect((await ctx.as('reception').post(`/api/appointments/${soon}/called`)).status).toBe(200);
    expect((await reminders()).body.calls).toHaveLength(0);
  });

  it('5 минут хойшлуулбал алга болж, 5 минутын дараа дахин гарна', async () => {
    await ctx.as('reception').post(`/api/appointments/${soon}/snooze`);
    expect((await reminders()).body.calls).toHaveLength(0);
    ctx.clock.current = new Date(localIso('2026-12-14', '09:57'));
    expect((await reminders()).body.calls).toHaveLength(1);
  });

  it('ажилтан цуцалсан цагийг "мэдэгдэх дуудлага" болгож, мэдэгдсэний дараа арилгана', async () => {
    const other = await book(ctx, b, localIso('2026-12-15', '10:00'));
    await ctx.as('reception').post(`/api/appointments/${other}/cancel`).send({ reason: 'Эмч өвчтэй' });
    let res = await reminders();
    expect(res.body.inform.map((c: { id: string }) => c.id)).toEqual([other]);
    await ctx.as('reception').post(`/api/appointments/${other}/informed`);
    res = await reminders();
    expect(res.body.inform).toHaveLength(0);
  });
});
