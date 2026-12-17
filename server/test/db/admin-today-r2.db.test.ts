import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { rooms } from '../../db/schema';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '09:50'));
  b = await seedBasics(ctx);
});

type Row = { id: string; status: string; visitStartedAt: string | null; visitFinishedAt: string | null };
const dayList = async (role: 'admin' | 'reception') => {
  const res = await ctx.as(role).get('/api/appointments?date=2026-12-14');
  expect(res.status).toBe(200);
  return res.body.appointments as Row[];
};

describe('Админы өнөөдрийн жагсаалт зөвхөн харах', () => {
  it('админ жагсаалт, үзлэгийн эхэлсэн, дууссан цагийг харна', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '10:00'));
    await ctx.as('reception').post(`/api/appointments/${id}/arrive`);
    ctx.clock.current = new Date(localIso('2026-12-14', '10:02'));
    const seat = await ctx.as('reception').post(`/api/appointments/${id}/seat`).send({});
    expect(seat.status).toBe(201);
    expect((await dayList('admin')).find((a) => a.id === id)).toMatchObject({
      status: 'in_treatment',
      visitStartedAt: localIso('2026-12-14', '10:02'),
      visitFinishedAt: null,
    });
    ctx.clock.current = new Date(localIso('2026-12-14', '10:31'));
    expect((await ctx.as('doctor').post(`/api/visits/${seat.body.visit.id}/finish`).send({})).status).toBe(200);
    expect((await dayList('admin')).find((a) => a.id === id)).toMatchObject({
      status: 'done',
      visitFinishedAt: localIso('2026-12-14', '10:31'),
    });
  });

  it('админ баталгаажуулах, ирсэн, өрөөнд оруулах, дуусгах, өрөө бэлэн болгохыг хийж чадахгүй', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '10:00'));
    for (const action of ['confirm', 'arrive']) {
      const res = await ctx.as('admin').post(`/api/appointments/${id}/${action}`);
      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/[А-Яа-яӨөҮүЁё]/);
    }
    await ctx.as('reception').post(`/api/appointments/${id}/arrive`);
    expect((await ctx.as('admin').post(`/api/appointments/${id}/seat`).send({})).status).toBe(403);
    const seat = await ctx.as('reception').post(`/api/appointments/${id}/seat`).send({});
    expect((await ctx.as('admin').post(`/api/visits/${seat.body.visit.id}/finish`).send({})).status).toBe(403);
    await ctx.db.update(rooms).set({ status: 'cleaning' }).where(eq(rooms.id, b.room2));
    expect((await ctx.as('admin').post(`/api/rooms/${b.room2}/ready`)).status).toBe(403);
    expect((await ctx.as('reception').post(`/api/rooms/${b.room2}/ready`)).status).toBe(200);
  });
});
