import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, timeEntries } from '../../db/schema';
import { AT_CLINIC, AWAY, seedBasics, setClockPoint, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  // Monday 2026-12-14, 09:00 in Ulaanbaatar; the branch is open 09:00–18:00.
  ctx.clock.current = new Date(localIso('2026-12-14', '09:00'));
  b = await seedBasics(ctx);
  await setClockPoint(ctx, b.branchId);
});

const audits = (action: string) => ctx.db.select().from(auditLog).where(eq(auditLog.action, action));

describe('Ирц зөвхөн эмнэлэг дээр', () => {
  it('эмнэлгийн радиус дотор ирц бүртгэгдэж, зөвхөн дотор/гадна, цаг, нарийвчлал хадгална', async () => {
    const res = await ctx.as('doctor').post('/api/clock/in').send(AT_CLINIC);
    expect(res.status).toBe(200);
    expect(res.body.open.clockIn).toBe(localIso('2026-12-14', '09:00'));
    const [entry] = await ctx.db.select().from(timeEntries);
    expect(entry).toMatchObject({ staffId: b.doctor, branchId: b.branchId, inAccuracyM: 25, autoClosed: false });
    const [audit] = await audits('clock.in');
    expect(audit.details).toEqual({ inside: true, accuracyM: 25 });
    // Coordinates are never stored.
    const stored = JSON.stringify([entry, await ctx.db.select().from(auditLog)]);
    expect(stored).not.toContain('47.90');
    expect(stored).not.toContain('106.9');
  });

  it('эмнэлгээс гадна бол ирц татгалзаж, ойлгомжтой мессеж өгнө; оролдлогыг гадна гэж тэмдэглэнэ', async () => {
    const res = await ctx.as('doctor').post('/api/clock/in').send(AWAY);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('outside_clinic');
    expect(res.body.message).toMatch(/эмнэлэг/i);
    expect(await ctx.db.select().from(timeEntries)).toHaveLength(0);
    const [refused] = await audits('clock.refused');
    expect(refused.details).toEqual({ kind: 'in', inside: false, accuracyM: 15 });
  });

  it('байршилгүй ирц татгалзана; салбарын байршил тохируулаагүй бол админд хандахыг хэлнэ', async () => {
    const none = await ctx.as('doctor').post('/api/clock/in').send({});
    expect(none.status).toBe(400);
    expect(none.body.message).toMatch(/байршил/i);
    await ctx.as('admin').patch(`/api/branches/${b.branchId}`).send({ clockLatitude: null, clockLongitude: null });
    const unset = await ctx.as('doctor').post('/api/clock/in').send(AT_CLINIC);
    expect(unset.status).toBe(409);
    expect(unset.body.code).toBe('no_clinic_location');
    expect(unset.body.message).toMatch(/Админ/);
  });

  it('явахдаа ч эмнэлэг дээр байх ёстой', async () => {
    await ctx.as('reception').post('/api/clock/in').send(AT_CLINIC);
    ctx.clock.current = new Date(localIso('2026-12-14', '17:00'));
    const away = await ctx.as('reception').post('/api/clock/out').send(AWAY);
    expect(away.status).toBe(403);
    expect(away.body.code).toBe('outside_clinic');
    const out = await ctx
      .as('reception')
      .post('/api/clock/out')
      .send({ ...AT_CLINIC, accuracy: 12.6 });
    expect(out.status).toBe(200);
    expect(out.body).toMatchObject({ open: null, todayMinutes: 480 });
    const [entry] = await ctx.db.select().from(timeEntries);
    expect(entry).toMatchObject({ outAccuracyM: 13, autoClosed: false });
  });
});

describe('Нээлттэй үлдсэн ээлж', () => {
  it('хаах цаг болохоос өмнө нээлттэй, дараа нь салбарын хаах цагт автоматаар хаагдаж тэмдэглэгдэнэ', async () => {
    await ctx.as('doctor').post('/api/clock/in').send(AT_CLINIC);
    ctx.clock.current = new Date(localIso('2026-12-14', '17:59'));
    expect((await ctx.as('doctor').get('/api/clock')).body.open).not.toBeNull();

    ctx.clock.current = new Date(localIso('2026-12-15', '08:00'));
    expect((await ctx.as('doctor').get('/api/clock')).body.open).toBeNull();
    const [entry] = await ctx.db.select().from(timeEntries);
    expect(entry.clockOut?.toISOString()).toBe(localIso('2026-12-14', '18:00'));
    expect(entry.autoClosed).toBe(true);
    expect(await audits('clock.auto_close')).toHaveLength(1);
    // The hours still count toward the month (and the doctor's pay).
    const summary = await ctx.as('admin').get('/api/time-entries/summary?month=2026-12');
    expect(summary.body.rows).toEqual([expect.objectContaining({ staffId: b.doctor, minutes: 540 })]);
  });

  it('хаах цагийн дараа ирсэн бол тэр өдөртөө нээлттэй, маргааш нь 0 цагтай хаагдаж админ засна', async () => {
    ctx.clock.current = new Date(localIso('2026-12-14', '19:00'));
    await ctx.as('doctor').post('/api/clock/in').send(AT_CLINIC);
    ctx.clock.current = new Date(localIso('2026-12-14', '21:00'));
    expect((await ctx.as('doctor').get('/api/clock')).body.open).not.toBeNull();
    ctx.clock.current = new Date(localIso('2026-12-15', '08:00'));
    await ctx.as('doctor').get('/api/clock');
    const [entry] = await ctx.db.select().from(timeEntries);
    expect(entry.autoClosed).toBe(true);
    const summary = await ctx.as('admin').get('/api/time-entries/summary?month=2026-12');
    expect(summary.body.rows).toEqual([expect.objectContaining({ staffId: b.doctor, minutes: 0 })]);
  });
});

describe('Админ ирцийн цагийг засна', () => {
  it('админ шалтгаантай засаж, аудит үлдэнэ; сарын нийт цаг шинэчлэгдэнэ', async () => {
    await ctx.as('doctor').post('/api/clock/in').send(AT_CLINIC);
    ctx.clock.current = new Date(localIso('2026-12-15', '08:00'));
    const list = await ctx.as('admin').get('/api/time-entries?month=2026-12');
    expect(list.status).toBe(200);
    expect(list.body.entries).toEqual([
      expect.objectContaining({ staffId: b.doctor, autoClosed: true, inAccuracyM: 25, correctedAt: null }),
    ]);
    const id = list.body.entries[0].id;
    const fix = await ctx
      .as('admin')
      .patch(`/api/time-entries/${id}`)
      .send({
        clockIn: localIso('2026-12-14', '09:00'),
        clockOut: localIso('2026-12-14', '17:00'),
        reason: 'Явлаа дарахаа мартсан',
      });
    expect(fix.status).toBe(200);
    expect(fix.body.entry).toMatchObject({ correctionReason: 'Явлаа дарахаа мартсан', autoClosed: true });
    const [audit] = await audits('clock.correct');
    expect(audit.details).toMatchObject({
      before: { clockOut: localIso('2026-12-14', '18:00') },
      after: { clockOut: localIso('2026-12-14', '17:00') },
    });
    const summary = await ctx.as('admin').get('/api/time-entries/summary?month=2026-12');
    expect(summary.body.rows[0].minutes).toBe(480);
  });

  it('эмч засах эрхгүй; шалтгаангүй эсвэл явсан нь ирснээс өмнө бол татгалзана', async () => {
    await ctx.as('doctor').post('/api/clock/in').send(AT_CLINIC);
    const [entry] = await ctx.db.select().from(timeEntries);
    const body = {
      clockIn: localIso('2026-12-14', '09:00'),
      clockOut: localIso('2026-12-14', '17:00'),
      reason: 'Засвар',
    };
    expect((await ctx.as('doctor').patch(`/api/time-entries/${entry.id}`).send(body)).status).toBe(403);
    expect((await ctx.as('doctor').get('/api/time-entries?month=2026-12')).status).toBe(403);
    const noReason = await ctx
      .as('admin')
      .patch(`/api/time-entries/${entry.id}`)
      .send({ ...body, reason: '' });
    expect(noReason.status).toBe(400);
    const backwards = await ctx
      .as('admin')
      .patch(`/api/time-entries/${entry.id}`)
      .send({
        ...body,
        clockOut: localIso('2026-12-14', '08:00'),
      });
    expect(backwards.status).toBe(400);
  });
});

describe('Салбарын ирцийн байршил', () => {
  it('админ салбарт байршил, радиус тохируулна; ресепшн тохируулж чадахгүй; буруу утгыг татгалзана', async () => {
    const ok = await ctx.as('admin').patch(`/api/branches/${b.branchId}`).send({
      clockLatitude: 47.91,
      clockLongitude: 106.91,
      clockRadiusM: 150,
    });
    expect(ok.status).toBe(200);
    expect(ok.body.branch).toMatchObject({ clockLatitude: 47.91, clockLongitude: 106.91, clockRadiusM: 150 });
    const reception = await ctx.as('reception').patch(`/api/branches/${b.branchId}`).send({ clockRadiusM: 300 });
    expect(reception.status).toBe(403);
    const tiny = await ctx.as('admin').patch(`/api/branches/${b.branchId}`).send({ clockRadiusM: 5 });
    expect(tiny.status).toBe(400);
    const half = await ctx.as('admin').patch(`/api/branches/${b.branchId}`).send({ clockLatitude: 47.91 });
    expect(half.status).toBe(400);
  });

  it('шинэ салбарын радиус анхнаасаа 100 м', async () => {
    const res = await ctx.as('admin').post('/api/branches').send({ name: 'Шинэ салбар', openingHours: {} });
    expect(res.status).toBe(201);
    expect(res.body.branch).toMatchObject({ clockRadiusM: 100, clockLatitude: null });
  });
});

describe('Салбарын нэг талбар засах', () => {
  it('салбарыг унтраахад хаяг, утас, ирцийн байршил хэвээр үлдэнэ', async () => {
    const res = await ctx.as('admin').patch(`/api/branches/${b.branchId}`).send({ active: false });
    expect(res.status).toBe(200);
    expect(res.body.branch).toMatchObject({
      active: false,
      address: 'Туршилтын гудамж 1',
      phone: '77001133',
      clockLatitude: 47.9,
      clockRadiusM: 100,
    });
  });
});
