import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import type { Response } from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  appointments,
  auditLog,
  settings,
  toothRecords,
  treatmentPlans,
  treatmentSteps,
  visits,
} from '../../db/schema';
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
});

describe('Дүрмийн текст серверийн тохиргооноос', () => {
  it('админ тоог өөрчилбөл "Дүрэм" дахь текст өөрчлөгдөнө', async () => {
    const before = await ctx.as('patient').get('/api/me/rules');
    expect(before.body).toMatchObject({ freeHours: 24, lockHours: 2, maxMoves: 2 });
    expect(before.body.texts.join(' ')).toContain('24');
    await ctx.as('admin').patch('/api/settings').send({ freeHours: 48, maxMoves: 1 });
    const after = await ctx.as('patient').get('/api/me/rules');
    expect(after.body.texts.join(' ')).toContain('48');
    expect(after.body.texts.join(' ')).toContain('дээд тал нь 1 удаа');
    expect(after.body.howToPay.join(' ')).toContain('онлайн төлбөр');
    expect(after.headers['cache-control']).toBe('no-store');
  });
});

describe('Сануулгын товч', () => {
  it('унтраавал ресепшний дуудлагын жагсаалтаас хасагдана, асаавал буцаж орно', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '10:00'));
    ctx.clock.current = new Date(localIso('2026-12-14', '09:55'));
    const calls = async () =>
      (await ctx.as('reception').get('/api/reminders')).body.calls.map((c: { id: string }) => c.id);
    expect(await calls()).toEqual([id]);

    const off = await ctx.as('patient').patch('/api/me/preferences').send({ remindersEnabled: false });
    expect(off.body).toEqual({ remindersEnabled: false });
    expect((await ctx.as('patient').get('/api/me/preferences')).body).toEqual({ remindersEnabled: false });
    expect(await calls()).toEqual([]);
    const audit = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'patient.preferences'));
    expect(audit).toHaveLength(1);

    await ctx.as('patient').patch('/api/me/preferences').send({ remindersEnabled: true });
    expect(await calls()).toEqual([id]);
  });

  it('буруу утгыг татгалзана', async () => {
    const res = await ctx.as('patient').patch('/api/me/preferences').send({ remindersEnabled: 'тийм' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('validation');
  });
});

describe('Шинэ захиалгын сул цаг', () => {
  const times = (query: string) => ctx.as('patient').get(`/api/me/available-times?${query}`);

  it('эмчийн завгүй цагийг хасаж, ажлын цагт багтаана', async () => {
    await book(ctx, b, localIso('2026-12-15', '10:00'), { patientId: b.patient2 });
    const res = await times(`date=2026-12-15&branchId=${b.branchId}&serviceId=${b.filling}&doctorId=${b.doctor}`);
    expect(res.status).toBe(200);
    const list: string[] = res.body.times;
    expect(list[0]).toBe(localIso('2026-12-15', '09:00'));
    expect(list).not.toContain(localIso('2026-12-15', '09:45'));
    expect(list).not.toContain(localIso('2026-12-15', '10:00'));
    expect(list).not.toContain(localIso('2026-12-15', '10:15'));
    expect(list).toContain(localIso('2026-12-15', '10:30'));
    expect(list.at(-1)).toBe(localIso('2026-12-15', '17:30'));
  });

  it('ням гарагт сул цаг байхгүй, 60 хоногоос хойш татгалзана', async () => {
    expect((await times(`date=2026-12-20&branchId=${b.branchId}&serviceId=${b.filling}`)).body.times).toEqual([]);
    expect((await times(`date=2027-03-01&branchId=${b.branchId}&serviceId=${b.filling}`)).body.code).toBe('too_far');
  });

  it('өөрийн өөр цагтай давхцах цагийг харуулахгүй', async () => {
    await book(ctx, b, localIso('2026-12-15', '12:00'), { doctorId: b.doctor2, roomId: b.room2 });
    const list: string[] = (
      await times(`date=2026-12-15&branchId=${b.branchId}&serviceId=${b.filling}&doctorId=${b.doctor}`)
    ).body.times;
    expect(list).not.toContain(localIso('2026-12-15', '12:00'));
    expect(list).toContain(localIso('2026-12-15', '12:30'));
  });
});

describe('Эмчилгээ, PDF', () => {
  async function seedTreatment() {
    const [plan] = await ctx.db
      .insert(treatmentPlans)
      .values({ patientId: b.patient1, doctorId: b.doctor, title: 'Ломбо эмчилгээ', status: 'active' })
      .returning();
    await ctx.db.insert(treatmentPlans).values({ patientId: b.patient1, doctorId: b.doctor, title: 'Ноорог' });
    await ctx.db.insert(treatmentSteps).values([
      { planId: plan.id, serviceId: b.filling, tooth: 16, seq: 1, status: 'done' },
      { planId: plan.id, serviceId: b.filling, tooth: 26, seq: 2 },
      { planId: plan.id, serviceId: b.filling, tooth: 36, seq: 3, status: 'cancelled' },
    ]);
    const apptId = await book(ctx, b, localIso('2026-12-14', '10:00'));
    await ctx.db.update(appointments).set({ status: 'done' }).where(eq(appointments.id, apptId));
    const [visit] = await ctx.db
      .insert(visits)
      .values({
        appointmentId: apptId,
        patientId: b.patient1,
        doctorId: b.doctor,
        status: 'done',
        internalNote: 'НУУЦ ТЭМДЭГЛЭЛ',
        finishedAt: new Date(localIso('2026-12-14', '10:30')),
      })
      .returning();
    await ctx.db
      .insert(toothRecords)
      .values({ patientId: b.patient1, visitId: visit.id, tooth: 16, condition: 'Ломбо тавьсан', createdBy: b.doctor });
  }

  it('явц, төлөвлөгөө, түүхийг харуулна; ноорог ба дотоод тэмдэглэл харагдахгүй', async () => {
    await seedTreatment();
    const res = await ctx.as('patient').get('/api/me/treatment');
    expect(res.body.progress).toEqual({ done: 1, total: 2 });
    expect(res.body.plans.map((p: { title: string }) => p.title)).toEqual(['Ломбо эмчилгээ']);
    expect(res.body.history[0]).toMatchObject({
      serviceName: 'Ломбо',
      teeth: [{ tooth: 16, condition: 'Ломбо тавьсан' }],
    });
    expect(JSON.stringify(res.body)).not.toContain('НУУЦ ТЭМДЭГЛЭЛ');
  });

  it('PDF-ийг сервер үүсгэж, кирилл фонт (DejaVu Sans) суулгана, аудит бичнэ', async () => {
    await seedTreatment();
    const res = await ctx.as('patient').get('/api/me/treatment-summary.pdf').buffer(true).parse(binary);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    const pdf = (res.body as Buffer).toString('latin1');
    expect(pdf.startsWith('%PDF-')).toBe(true);
    expect(pdf).toMatch(/\/FontName \/[A-Z]{6}\+DejaVuSans/);
    expect(pdf).toContain('/ToUnicode');
    const audit = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'patient.summary_pdf'));
    expect(audit).toHaveLength(1);
  });
});

describe('PWA manifest ба дүрс', () => {
  it('manifest нь эмнэлгийн нэрээр, богино нэр 12 тэмдэгт, start_url /app', async () => {
    await ctx.db.update(settings).set({ clinicName: 'Инээмсэглэл Шүдний Эмнэлэг' }).where(eq(settings.id, true));
    ctx.clock.current = new Date(ctx.clock.current.getTime() + 61_000); // past the 60 s clinic cache
    const res = await ctx.api.get('/app/manifest.webmanifest');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/manifest+json');
    const m = JSON.parse(res.text);
    expect(m).toMatchObject({ name: 'Инээмсэглэл Шүдний Эмнэлэг', short_name: 'Инээмсэглэл', start_url: '/app' });
  });

  it('лого байхгүй бол шүдний дүрс, лого оруулсан бол түүнийг 192/512 болгоно', async () => {
    const icon = async (size: number) =>
      sharp((await ctx.api.get(`/app/icons/${size}.png`).buffer(true).parse(binary)).body as Buffer).metadata();
    expect(await icon(192)).toMatchObject({ width: 192, height: 192, format: 'png' });

    const red = await sharp({ create: { width: 40, height: 20, channels: 3, background: '#ff0000' } })
      .png()
      .toBuffer();
    await ctx.storage.upload('branding', 'logo.png', red, 'image/png');
    await ctx.db.update(settings).set({ clinicLogo: 'logo.png' }).where(eq(settings.id, true));
    const res = await ctx.api.get('/app/icons/512.png').buffer(true).parse(binary);
    const { data, info } = await sharp(res.body as Buffer)
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(info).toMatchObject({ width: 512, height: 512 });
    const centre = (256 * 512 + 256) * info.channels;
    expect([data[centre], data[centre + 1], data[centre + 2]]).toEqual([255, 0, 0]);
    expect((await ctx.api.get('/app/icons/100.png')).status).toBe(404);
  });

  it('service worker /app хүрээтэй, API-г кэшлэхгүй', async () => {
    const res = await ctx.api.get('/app/sw.js');
    expect(res.headers['service-worker-allowed']).toBe('/app');
    expect(res.text).toContain("url.pathname.startsWith('/api/')");
  });
});
