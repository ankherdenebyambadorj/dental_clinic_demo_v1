import { eq } from 'drizzle-orm';
import type { Response } from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { appointments, auditLog, treatmentPlans, treatmentSteps, visits } from '../../db/schema';
import { book, linkedPatient, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

const binary = (res: Response, cb: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
  await linkedPatient(ctx, 'patient', b.patient1);
  await linkedPatient(ctx, 'other', b.patient2);
});

describe('Цуцалсны дараа хамгийн ойрын сул цаг', () => {
  it('ижил эмч, үйлчилгээгээр хамгийн ойрын сул цагийг санал болгоно', async () => {
    const id = await book(ctx, b, localIso('2026-12-16', '10:00'));
    // Doctor busy all of the 15th morning with another patient.
    await book(ctx, b, localIso('2026-12-15', '09:00'), { patientId: b.patient2 });
    const cancel = await ctx.as('patient').post(`/api/me/appointments/${id}/cancel`).send({});
    expect(cancel.status).toBe(200);
    const res = await ctx.as('patient').get(`/api/me/nearest-time?appointmentId=${id}`);
    expect(res.status).toBe(200);
    // Today (14th) after 08:00: 09:00 is the first free start.
    expect(res.body.slot).toEqual({
      startsAt: localIso('2026-12-14', '09:00'),
      branchId: b.branchId,
      serviceId: b.filling,
      doctorId: b.doctor,
    });
  });

  it('өөр өвчтөний цагийг татгалзана', async () => {
    const id = await book(ctx, b, localIso('2026-12-16', '10:00'));
    const res = await ctx.as('other').get(`/api/me/nearest-time?appointmentId=${id}`);
    expect(res.status).toBe(404);
  });
});

async function finishedVisit(patientId = b.patient1) {
  const apptId = await book(ctx, b, localIso('2026-12-14', '09:00'), { patientId });
  const [visit] = await ctx.db
    .insert(visits)
    .values({
      appointmentId: apptId,
      patientId,
      doctorId: b.doctor,
      status: 'done',
      internalNote: 'ДОТООД',
      finishedAt: new Date(localIso('2026-12-14', '09:30')),
    })
    .returning();
  await ctx.db.update(appointments).set({ status: 'done' }).where(eq(appointments.id, apptId));
  return visit.id;
}

describe('Тодорхойлолтын PDF', () => {
  it('өвчтөн өөрийн дууссан үзлэгийн тодорхойлолтыг татна, аудит бичигдэнэ', async () => {
    const visitId = await finishedVisit();
    const res = await ctx
      .as('patient')
      .get(`/api/me/reference-letter.pdf?visitId=${visitId}&purpose=employer`)
      .buffer(true)
      .parse(binary);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect((res.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
    const audit = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'patient.reference_letter'));
    expect(audit).toHaveLength(1);
    expect(audit[0].details).toEqual({ visitId, purpose: 'employer' });
  });

  it('өөр өвчтөний, дуусаагүй үзлэг болон буруу зорилгыг татгалзана', async () => {
    const visitId = await finishedVisit();
    expect((await ctx.as('other').get(`/api/me/reference-letter.pdf?visitId=${visitId}&purpose=employer`)).status).toBe(
      404,
    );
    await ctx.db.update(visits).set({ status: 'in_progress' }).where(eq(visits.id, visitId));
    expect(
      (await ctx.as('patient').get(`/api/me/reference-letter.pdf?visitId=${visitId}&purpose=insurance`)).status,
    ).toBe(404);
    expect((await ctx.as('patient').get(`/api/me/reference-letter.pdf?visitId=${visitId}&purpose=bank`)).status).toBe(
      400,
    );
  });
});

describe('Эмчилгээний явц: дараагийн алхам', () => {
  it('идэвхтэй төлөвлөгөөний эхний хийгдээгүй алхам, ойролцоо үнэтэй', async () => {
    const [plan] = await ctx.db
      .insert(treatmentPlans)
      .values({ patientId: b.patient1, doctorId: b.doctor, title: 'Туршилт', status: 'active' })
      .returning();
    await ctx.db.insert(treatmentSteps).values([
      { planId: plan.id, serviceId: b.filling, tooth: 36, seq: 1, status: 'done', price: 50_000 },
      { planId: plan.id, serviceId: b.filling, tooth: 37, seq: 2, status: 'planned', price: 60_000 },
    ]);
    const res = await ctx.as('patient').get('/api/me/treatment');
    expect(res.body.next).toEqual({ planTitle: 'Туршилт', serviceName: 'Ломбо', tooth: 37, price: 60_000 });
  });

  it('ноорог төлөвлөгөөний алхмыг харуулахгүй', async () => {
    const [plan] = await ctx.db
      .insert(treatmentPlans)
      .values({ patientId: b.patient1, doctorId: b.doctor, title: 'Ноорог', status: 'draft' })
      .returning();
    await ctx.db.insert(treatmentSteps).values({ planId: plan.id, serviceId: b.filling, seq: 1, price: 10_000 });
    expect((await ctx.as('patient').get('/api/me/treatment')).body.next).toBeNull();
  });
});
