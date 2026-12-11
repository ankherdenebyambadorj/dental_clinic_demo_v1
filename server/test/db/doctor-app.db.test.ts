import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { invoices, materials, staff, visits } from '../../db/schema';
import { book, linkedPatient, seedBasics, WEEK_HOURS, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

/** Reception books a 10:00 filling for doctor 1, marks it arrived, and the doctor starts the visit. */
async function startedVisit(): Promise<{ appointmentId: string; visitId: string }> {
  const appointmentId = await book(ctx, b, localIso('2026-12-14', '10:00'));
  ctx.clock.current = new Date(localIso('2026-12-14', '09:55'));
  expect((await ctx.as('reception').post(`/api/appointments/${appointmentId}/arrive`)).status).toBe(200);
  const res = await ctx.as('doctor').post('/api/visits').send({ appointmentId });
  expect(res.status).toBe(201);
  return { appointmentId, visitId: res.body.visit.id as string };
}

async function stock(id: string): Promise<number> {
  const [m] = await ctx.db.select().from(materials).where(eq(materials.id, id));
  return m.qty;
}

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

describe('Эмчийн апп: өөр эмчийн үзлэг', () => {
  it('эмч өөрийн үзлэгийг нээж, дуусгахад ашиглах материал, нэхэмжлэхийн дүнг харна', async () => {
    const { visitId } = await startedVisit();
    const res = await ctx.as('doctor').get(`/api/visits/${visitId}`);
    expect(res.status).toBe(200);
    expect(res.body.visit).toMatchObject({ id: visitId, status: 'in_progress', internalNote: '', patientAdvice: '' });
    expect(res.body.patient).toMatchObject({ id: b.patient1, fullName: 'Туршилт Бат' });
    expect(res.body.finish.invoiceTotal).toBe(50_000);
    expect(res.body.finish.materials).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Бээлий', qty: 2, unit: 'хос' }),
        expect.objectContaining({ name: 'Композит', qty: 3, unit: 'гр' }),
      ]),
    );
  });

  it('эмч өөр эмчийн үзлэгийг нээж чадахгүй', async () => {
    const { visitId } = await startedVisit();
    const res = await ctx.as('doctor2').get(`/api/visits/${visitId}`);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ code: 'not_your_appointment', message: expect.any(String) });
    expect(res.body.visit).toBeUndefined();
  });

  it('эмч өөрийн үзлэгт дотоод тэмдэглэл, өвчтөнд өгөх зөвлөгөөг тусад нь хадгална', async () => {
    const { visitId } = await startedVisit();
    const res = await ctx
      .as('doctor')
      .patch(`/api/visits/${visitId}/note`)
      .send({ note: 'Дотоод: 36 гүн цоорол', advice: '2 цаг юм идэхгүй' });
    expect(res.status).toBe(200);
    const [row] = await ctx.db.select().from(visits).where(eq(visits.id, visitId));
    expect(row.internalNote).toBe('Дотоод: 36 гүн цоорол');
    expect(row.patientAdvice).toBe('2 цаг юм идэхгүй');
  });

  it('эмч өөр эмчийн үзлэгийн тэмдэглэл, зөвлөгөөг өөрчилж чадахгүй', async () => {
    const { visitId } = await startedVisit();
    const res = await ctx.as('doctor2').patch(`/api/visits/${visitId}/note`).send({ note: 'x', advice: 'y' });
    expect(res.status).toBe(403);
    const [row] = await ctx.db.select().from(visits).where(eq(visits.id, visitId));
    expect(row).toMatchObject({ internalNote: '', patientAdvice: '' });
  });

  it('эмч өөр эмчийн үзлэгийг дуусгаж чадахгүй, нэхэмжлэх үүсэхгүй, материал хасагдахгүй', async () => {
    const { visitId } = await startedVisit();
    const res = await ctx.as('doctor2').post(`/api/visits/${visitId}/finish`).send({ advice: 'y' });
    expect(res.status).toBe(403);
    expect(await ctx.db.select().from(invoices)).toHaveLength(0);
    expect(await stock(b.gloves)).toBe(10);
  });
});

describe('Эмчийн апп: үзлэгийг хоёр удаа дуусгах', () => {
  it('дараалан хоёр удаа дуусгахад нэг л нэхэмжлэх үүсч, материал нэг удаа хасагдана', async () => {
    const { visitId } = await startedVisit();
    const first = await ctx.as('doctor').post(`/api/visits/${visitId}/finish`).send({ advice: 'Зөвлөгөө' });
    const second = await ctx.as('doctor').post(`/api/visits/${visitId}/finish`).send({ advice: 'Зөвлөгөө' });
    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('already_done');
    expect(await ctx.db.select().from(invoices)).toHaveLength(1);
    expect(await stock(b.gloves)).toBe(8);
  });

  it('зэрэг хоёр хүсэлт ирэхэд нэг л нэхэмжлэх үүсч, материал нэг удаа хасагдана', async () => {
    const { visitId } = await startedVisit();
    const results = await Promise.all([
      ctx.as('doctor').post(`/api/visits/${visitId}/finish`).send({}),
      ctx.as('doctor').post(`/api/visits/${visitId}/finish`).send({}),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const rows = await ctx.db.select().from(invoices).where(eq(invoices.visitId, visitId));
    expect(rows).toHaveLength(1);
    expect(rows[0].total).toBe(50_000);
    expect(await stock(b.gloves)).toBe(8);
  });
});

describe('Эмчийн апп: зөвлөгөө өвчтөнд, дотоод тэмдэглэл зөвхөн ажилтанд', () => {
  it('өвчтөн зөвлөгөөг харна, дотоод тэмдэглэлийг хэзээ ч харахгүй', async () => {
    await linkedPatient(ctx, 'patientA', b.patient1);
    const { visitId } = await startedVisit();
    await ctx
      .as('doctor')
      .post(`/api/visits/${visitId}/finish`)
      .send({ note: 'НУУЦ ДОТООД', advice: 'Өдөрт 2 удаа угаана' });
    const res = await ctx.as('patientA').get('/api/me/treatment');
    expect(res.status).toBe(200);
    expect(res.body.history[0].advice).toBe('Өдөрт 2 удаа угаана');
    expect(JSON.stringify(res.body)).not.toContain('НУУЦ ДОТООД');
  });
});

describe('Эмчийн апп: хуваарь', () => {
  it('эмч зөвхөн өөрийн цагийг харж, сул завсрыг авна', async () => {
    await ctx.db.update(staff).set({ workHours: WEEK_HOURS }).where(eq(staff.id, b.doctor));
    await book(ctx, b, localIso('2026-12-14', '10:00'));
    await book(ctx, b, localIso('2026-12-14', '10:00'), {
      doctorId: b.doctor2,
      roomId: b.room2,
      patientId: b.patient2,
    });
    const res = await ctx.as('doctor').get('/api/doctor/schedule?from=2026-12-14&days=7');
    expect(res.status).toBe(200);
    expect(res.body.days).toHaveLength(7);
    const monday = res.body.days[0];
    expect(monday.date).toBe('2026-12-14');
    expect(monday.hours).toEqual(['09:00', '18:00']);
    expect(monday.appointments).toHaveLength(1);
    expect(monday.appointments[0]).toMatchObject({ patientName: 'Туршилт Бат', serviceName: 'Ломбо' });
    expect(monday.appointments[0].patientPhone).toBeUndefined();
    expect(monday.gaps).toEqual([
      { start: '09:00', end: '10:00', minutes: 60 },
      { start: '10:30', end: '18:00', minutes: 450 },
    ]);
    const sunday = res.body.days[6];
    expect(sunday).toMatchObject({ date: '2026-12-20', hours: null, appointments: [], gaps: [] });
  });

  it('ресепшн эмчийн апп-ын хуваарийг нээж чадахгүй', async () => {
    const res = await ctx.as('reception').get('/api/doctor/schedule?from=2026-12-14&days=7');
    expect(res.status).toBe(403);
  });

  it('буруу огноо, хэт олон хоногийг татгалзана', async () => {
    expect((await ctx.as('doctor').get('/api/doctor/schedule?from=2026-13-40&days=7')).status).toBe(400);
    expect((await ctx.as('doctor').get('/api/doctor/schedule?from=2026-12-14&days=60')).status).toBe(400);
  });
});

describe('Эмчийн апп: профайл', () => {
  it('эмч өөрийн нэр, утас, ажлын цагийг харна', async () => {
    await ctx.db.update(staff).set({ workHours: WEEK_HOURS, phone: '99001122' }).where(eq(staff.id, b.doctor));
    const res = await ctx.as('doctor').get('/api/doctor/profile');
    expect(res.status).toBe(200);
    expect(res.body.profile).toMatchObject({
      fullName: 'Туршилт doctor',
      phone: '99001122',
      email: 'doctor@example.com',
      branchName: 'Төв салбар',
      photoUrl: null,
    });
    expect(res.body.profile.workHours.mon).toEqual(['09:00', '18:00']);
  });

  it('админ эмчийн апп-ын профайлыг нээж чадахгүй', async () => {
    expect((await ctx.as('admin').get('/api/doctor/profile')).status).toBe(403);
  });
});

describe('Эмчийн апп: суулгах (PWA)', () => {
  it('manifest нь эмнэлгийн нэр + " Эмч", богино нэр "Эмч", эхлэх хаяг /doctor', async () => {
    const res = await ctx.api.get('/doctor/manifest.webmanifest');
    expect(res.status).toBe(200);
    const manifest = JSON.parse(res.text);
    expect(manifest).toMatchObject({
      name: 'Туршилтын эмнэлэг Эмч',
      short_name: 'Эмч',
      start_url: '/doctor',
      scope: '/doctor',
    });
    expect(manifest.icons[0].src).toMatch(/^\/doctor\/icons\/192\.png\?v=/);
    const icon = await ctx.api.get('/doctor/icons/512.png');
    expect(icon.status).toBe(200);
    expect(icon.type).toBe('image/png');
  });
});
