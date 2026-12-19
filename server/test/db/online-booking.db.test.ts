import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { appointments } from '../../db/schema';
import { seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

let ipCounter = 0;
function bookOnline(startsAt: string, phone = '88001100', ip = `10.0.0.${++ipCounter}`) {
  return ctx.api
    .post('/api/public/bookings')
    .set('X-Forwarded-For', ip)
    .send({ branchId: b.branchId, serviceId: b.filling, startsAt, fullName: 'Онлайн Туршилт', phone });
}

describe('Онлайн захиалга (дүрэм 7)', () => {
  it('нэвтрэлгүйгээр баталгаажсан цаг үүсгэж, эмч өрөөг автоматаар сонгоно', async () => {
    const res = await bookOnline(localIso('2026-12-15', '10:00'));
    expect(res.status).toBe(201);
    expect(res.body.appointment.status).toBe('confirmed');
    const [row] = await ctx.db.select().from(appointments);
    expect(row.source).toBe('online');
    expect([b.doctor, b.doctor2]).toContain(row.doctorId);
  });

  it('нэг утсанд 2-оос олон ирэх онлайн захиалга өгөхгүй', async () => {
    expect((await bookOnline(localIso('2026-12-15', '10:00'))).status).toBe(201);
    expect((await bookOnline(localIso('2026-12-16', '10:00'))).status).toBe(201);
    const third = await bookOnline(localIso('2026-12-17', '10:00'));
    expect(third.status).toBe(409);
    expect(third.body.code).toBe('too_many_open_requests');
  });

  it('нэг IP-ээс хэт олон хүсэлтийг хязгаарлана', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const res = await bookOnline(localIso('2026-12-15', '10:00'), `8800${String(1000 + i)}`, '10.9.9.9');
      statuses.push(res.status);
    }
    expect(statuses.at(-1)).toBe(429);
  });

  it('нэг утаснаас хэт олон хүсэлтийг хязгаарлана', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await bookOnline('bad', '88001199')).status);
    expect(statuses.slice(0, 5).every((s) => s === 400)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  it('ням гараг, өнгөрсөн цагийг татгалзана', async () => {
    expect((await bookOnline(localIso('2026-12-20', '10:00'))).body.code).toBe('sunday');
    expect((await bookOnline(localIso('2026-12-13', '10:00'))).body.code).toBe('in_past');
  });

  it('бүх эмч завгүй бол татгалзана', async () => {
    await bookOnline(localIso('2026-12-15', '10:00'), '88001101');
    await bookOnline(localIso('2026-12-15', '10:00'), '88001102');
    const res = await bookOnline(localIso('2026-12-15', '10:00'), '88001103');
    expect(res.status).toBe(409);
  });

  it('буруу утасны дугаарыг монголоор татгалзана', async () => {
    const res = await bookOnline(localIso('2026-12-15', '10:00'), '123');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/8 оронтой/);
  });
});
