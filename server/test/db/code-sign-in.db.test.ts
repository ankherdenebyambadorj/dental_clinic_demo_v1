import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, settings } from '../../db/schema';
import { seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

const anon = (token: string) =>
  ctx.signIn(token, { userId: randomUUID(), email: '', emailVerified: false, anonymous: true });

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
  for (const token of ['anon1', 'anon2', 'anon3']) anon(token);
  ctx.signIn('google', { userId: randomUUID(), email: 'google.user@example.com', emailVerified: true });
});

const switchOn = () => ctx.db.update(settings).set({ codeSignInEnabled: true });
const createCode = (token = 'reception', patientId = b.patient1) =>
  ctx.as(token).post(`/api/patients/${patientId}/sign-in-code`).send({});
const redeem = (code: string, token = 'anon1') => ctx.as(token).post('/api/me/sign-in-code').send({ code });

describe('Кодоор нэвтрэх (Google-гүй, 6 орон)', () => {
  it('унтраалттай үед код гаргахгүй, нэвтрэхгүй; тохиргоонд харагдана', async () => {
    expect((await ctx.api.get('/api/public/auth-config')).body.codeSignIn).toBe(false);
    const res = await createCode();
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('code_sign_in_off');
    expect((await ctx.as('anon1').get('/api/me')).status).toBe(401);
  });

  it('ресепшний 6 оронтой код 15 минут хүчинтэй, нэг удаа ажиллаж, өвчтөнийг шууд холбоно', async () => {
    await switchOn();
    expect((await ctx.api.get('/api/public/auth-config')).body.codeSignIn).toBe(true);
    expect((await ctx.as('anon1').get('/api/me')).body).toMatchObject({ kind: 'none', anonymous: true });
    const created = await createCode();
    expect(created.status).toBe(201);
    expect(created.body.code).toMatch(/^\d{6}$/);
    expect(new Date(created.body.expiresAt).getTime() - ctx.clock.current.getTime()).toBe(15 * 60_000);

    expect((await redeem(created.body.code)).status).toBe(200);
    expect((await ctx.as('anon1').get('/api/me')).body).toMatchObject({
      kind: 'patient',
      status: 'linked',
      patient: { id: b.patient1 },
    });
    expect((await ctx.as('anon1').get('/api/me/appointments')).status).toBe(200);
    expect((await redeem(created.body.code, 'anon2')).status).toBe(400);
    const audit = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'patient_link.signin_code_redeem'));
    expect(audit).toHaveLength(1);
  });

  it('16 дахь минутад, шинэ код гарсны дараа хуучин код ажиллахгүй', async () => {
    await switchOn();
    const first = (await createCode()).body.code as string;
    const second = (await createCode()).body.code as string;
    expect((await redeem(first)).status).toBe(400);
    ctx.clock.current = new Date(localIso('2026-12-14', '08:16'));
    expect((await redeem(second)).status).toBe(400);
  });

  it('Google-ээр нэвтэрсэн хүн 6 оронтой код биш 8 оронтойг ашиглана; 8 оронтой код энд ажиллахгүй', async () => {
    await switchOn();
    const code = (await createCode()).body.code as string;
    const google = await redeem(code, 'google');
    expect(google.status).toBe(409);
    expect(google.body.code).toBe('not_code_session');
    const eight = (await ctx.as('reception').post(`/api/patients/${b.patient1}/link-code`).send({})).body.code;
    expect((await redeem(eight)).status).toBe(400);
    expect((await ctx.as('anon1').post('/api/me/link-code').send({ code })).status).toBe(400);
  });

  it('нэг хүн 5 удаа буруу оруулбал хаагдана; нийтдээ олон буруу оролдлого гарвал түр зогсоно', async () => {
    await switchOn();
    const code = (await createCode()).body.code as string;
    for (let i = 0; i < 5; i += 1) expect((await redeem('000000', 'anon1')).status).toBe(400);
    expect((await redeem(code, 'anon1')).status).toBe(429);
    for (let i = 0; i < 15; i += 1) {
      const token = `bulk${i}`;
      anon(token);
      await redeem('000000', token);
    }
    const paused = await redeem(code, 'anon2');
    expect(paused.status).toBe(429);
    expect(paused.body.code).toBe('code_sign_in_paused');
    ctx.clock.current = new Date(localIso('2026-12-14', '09:01'));
    const fresh = (await createCode()).body.code as string;
    expect((await redeem(fresh, 'anon3')).status).toBe(200);
  });

  it('эмч код гаргах эрхгүй; админ асааж, ресепшн асаах эрхгүй; унтраавал нэвтэрсэн кодын хэрэглэгч гарна', async () => {
    expect((await ctx.as('reception').patch('/api/settings').send({ codeSignInEnabled: true })).status).toBe(403);
    expect((await ctx.as('admin').patch('/api/settings').send({ codeSignInEnabled: true })).status).toBe(200);
    expect((await createCode('doctor')).status).toBe(403);
    const code = (await createCode()).body.code as string;
    expect((await redeem(code)).status).toBe(200);
    await ctx.as('admin').patch('/api/settings').send({ codeSignInEnabled: false });
    expect((await ctx.as('anon1').get('/api/me')).status).toBe(401);
    expect((await ctx.as('anon1').get('/api/me/appointments')).status).toBe(401);
  });
});
