import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { appointments, auditLog, invoices, rooms } from '../../db/schema';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

async function arrived(serviceId?: string) {
  const id = await book(ctx, b, localIso('2026-12-14', '10:00'), serviceId ? { serviceId } : {});
  ctx.clock.current = new Date(localIso('2026-12-14', '09:55'));
  const res = await ctx.as('reception').post(`/api/appointments/${id}/arrive`);
  expect(res.status).toBe(200);
  return id;
}

async function start(appointmentId: string, token = 'doctor') {
  return ctx.as(token).post('/api/visits').send({ appointmentId });
}

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

describe('Үзлэг дуусгах (дүрэм 2)', () => {
  // Round 2: the doctor starts, reception finishes; the room is free again at once (no cleaning step).
  it('эмч эхлүүлж, ресепшн дуусгахад бүх зүйл нэг гүйлгээнд хийгдэнэ', async () => {
    const apptId = await arrived();
    const started = await start(apptId);
    expect(started.status).toBe(201);
    const visitId = started.body.visit.id;

    const res = await ctx.as('reception').post(`/api/visits/${visitId}/finish`).send({});
    expect(res.status).toBe(200);

    const [appt] = await ctx.db.select().from(appointments).where(eq(appointments.id, apptId));
    expect(appt.status).toBe('done');

    expect(res.body).not.toHaveProperty('lowStock');

    const inv = await ctx.db.select().from(invoices);
    expect(inv).toHaveLength(1);
    expect(inv[0].total).toBe(50_000);
    expect(res.body.invoice.total).toBe(50_000);

    const [room] = await ctx.db.select().from(rooms).where(eq(rooms.id, b.room1));
    expect(room.status).toBe('ready');

    const audits = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'visit.finish'));
    expect(audits).toHaveLength(1);
  });

  it('үнэ 0 бол нэхэмжлэх үүсгэхгүй', async () => {
    const apptId = await arrived(b.consult);
    const visitId = (await start(apptId)).body.visit.id;
    const res = await ctx.as('reception').post(`/api/visits/${visitId}/finish`).send({});
    expect(res.status).toBe(200);
    expect(res.body.invoice).toBeNull();
    expect(await ctx.db.select().from(invoices)).toHaveLength(0);
  });

  it('өөр эмч эхлүүлж, дуусгаж чадахгүй', async () => {
    const apptId = await arrived();
    expect((await start(apptId, 'doctor2')).status).toBe(403);
    const visitId = (await start(apptId)).body.visit.id;
    expect((await ctx.as('doctor2').post(`/api/visits/${visitId}/finish`).send({})).status).toBe(403);
  });

  it('ресепшн үзлэг эхлүүлэх эрхгүй', async () => {
    const apptId = await arrived();
    expect((await start(apptId, 'reception')).status).toBe(403);
  });

  it('ирээгүй өвчтөний үзлэг эхлэхгүй', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '11:00'));
    const res = await start(id);
    expect(res.status).toBe(409);
  });

  it('дууссан үзлэгийг дахин дуусгахгүй', async () => {
    const visitId = (await start(await arrived())).body.visit.id;
    await ctx.as('reception').post(`/api/visits/${visitId}/finish`).send({});
    const again = await ctx.as('reception').post(`/api/visits/${visitId}/finish`).send({});
    expect(again.status).toBe(409);
    expect(await ctx.db.select().from(invoices)).toHaveLength(1);
  });

  // Round 2: the admin watches the day but does not run it (this used to be allowed).
  it('админ үзлэг эхлүүлэх, дуусгах эрхгүй; ресепшн дуусгана', async () => {
    const appointmentId = await arrived();
    expect((await start(appointmentId, 'admin')).status).toBe(403);
    const visitId = (await start(appointmentId)).body.visit.id;
    expect((await ctx.as('admin').post(`/api/visits/${visitId}/finish`).send({})).status).toBe(403);
    expect((await ctx.as('reception').post(`/api/visits/${visitId}/finish`).send({})).status).toBe(200);
  });
});

describe('Шүдний диаграм (FDI)', () => {
  it('эмч өөрийн өвчтөнд FDI дугаартай бичлэг нэмнэ, буруу дугаарыг татгалзана', async () => {
    await book(ctx, b, localIso('2026-12-14', '10:00'));
    const ok = await ctx
      .as('doctor')
      .post(`/api/patients/${b.patient1}/teeth`)
      .send({ tooth: 36, condition: 'Цоорол' });
    expect(ok.status).toBe(201);
    const bad = await ctx
      .as('doctor')
      .post(`/api/patients/${b.patient1}/teeth`)
      .send({ tooth: 19, condition: 'Цоорол' });
    expect(bad.status).toBe(400);
    const reception = await ctx
      .as('reception')
      .post(`/api/patients/${b.patient1}/teeth`)
      .send({ tooth: 11, condition: 'x' });
    expect(reception.status).toBe(403);
  });
});
