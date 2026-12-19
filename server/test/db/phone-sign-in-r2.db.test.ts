import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, patients, settings, smsLog } from '../../db/schema';
import { FakeSmsGateway } from '../../integrations/sms';
import { seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const sms = new FakeSmsGateway();
const ctx = createTestContext({ sms });
const noGateway = createTestContext({ sms: null });
afterAll(async () => {
  await ctx.close();
  await noGateway.close();
});
let b: Basics;

const PHONE = '99110011'; // Туршилт Бат in the fixtures

const anon = (token: string) =>
  ctx.signIn(token, { userId: randomUUID(), email: '', emailVerified: false, anonymous: true });

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
  sms.sent.length = 0;
  for (const token of ['anon1', 'anon2', 'anon3', 'anon4', 'anon5']) anon(token);
  ctx.signIn('google', { userId: randomUUID(), email: 'google.user@example.com', emailVerified: true });
});

const smsOn = () => ctx.db.update(settings).set({ smsEnabled: true, smsPrice: 30, clinicName: 'Туршилт Шүд' });
const ask = (phone = PHONE, token = 'anon1') => ctx.as(token).post('/api/me/phone-code').send({ phone });
const verify = (code: string, phone = PHONE, token = 'anon1') =>
  ctx.as(token).post('/api/me/phone-code/verify').send({ phone, code });
const lastCode = () => /(\d{6})/.exec(sms.sent.at(-1)?.text ?? '')?.[1] ?? '';

describe('Утсаар нэвтрэх: SMS асаагүй үед (R2.8)', () => {
  it('SMS унтраалттай бол код илгээхгүй, эмнэлэг SMS асаахыг хэлнэ', async () => {
    expect((await ctx.api.get('/api/public/auth-config')).body.phoneSignIn).toBe(false);
    // SMS and the reception code both off: a device without Google stays signed out.
    expect((await ask()).status).toBe(401);
    await ctx.db.update(settings).set({ codeSignInEnabled: true });
    const res = await ask();
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('sms_off');
    expect(res.body.message).toContain('SMS');
    expect(sms.sent).toHaveLength(0);
  });

  it('SMS асаалттай ч илгээх үйлчилгээ тохируулаагүй бол утсаар нэвтрэх боломжгүй', async () => {
    await smsOn();
    expect((await noGateway.api.get('/api/public/auth-config')).body.phoneSignIn).toBe(false);
    expect((await ctx.api.get('/api/public/auth-config')).body.phoneSignIn).toBe(true);
  });
});

describe('Утсаар нэвтрэх: SMS код (R2.8)', () => {
  it('бүртгэлтэй утсанд 6 оронтой код илгээж, нэг удаа ажиллаж, өвчтөнийг шууд холбоно', async () => {
    await smsOn();
    const res = await ask();
    expect(res.status).toBe(200);
    expect(sms.sent).toHaveLength(1);
    expect(sms.sent[0].to).toBe(PHONE);
    expect(sms.sent[0].text).toContain('Туршилт Шүд');
    const code = lastCode();
    expect(code).toMatch(/^\d{6}$/);

    expect((await verify(code)).status).toBe(200);
    expect((await ctx.as('anon1').get('/api/me')).body).toMatchObject({
      kind: 'patient',
      status: 'linked',
      patient: { id: b.patient1 },
    });
    expect((await verify(code, PHONE, 'anon2')).status).toBe(400);

    const [log] = await ctx.db.select().from(smsLog);
    expect(log).toMatchObject({ kind: 'sign_in_code', appointmentId: null, patientId: b.patient1, price: 30 });
    const redeemed = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'patient_link.sms_code_redeem'));
    expect(redeemed).toHaveLength(1);
    expect(JSON.stringify(await ctx.db.select().from(auditLog))).not.toContain(PHONE);
  });

  it('бүртгэлгүй утсанд SMS илгээхгүй ч хариу нь яг адилхан (бүртгэл таагдахгүй)', async () => {
    await smsOn();
    const known = await ask(PHONE, 'anon1');
    const unknown = await ask('88887777', 'anon2');
    expect(unknown.status).toBe(known.status);
    expect(unknown.body).toEqual(known.body);
    expect(sms.sent.map((s) => s.to)).toEqual([PHONE]);
  });

  it('код зөвхөн илгээсэн утсанд хүчинтэй', async () => {
    await smsOn();
    await ask();
    const res = await verify(lastCode(), '99110022');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('invalid_code');
  });

  it('10 минутын дараа болон шинэ код ирсний дараа хуучин код ажиллахгүй', async () => {
    await smsOn();
    await ask();
    const first = lastCode();
    await ask(PHONE, 'anon2');
    expect((await verify(first, PHONE, 'anon2')).status).toBe(400);
    const second = lastCode();
    ctx.clock.current = new Date(ctx.clock.current.getTime() + 11 * 60_000);
    expect((await verify(second, PHONE, 'anon2')).status).toBe(400);
  });

  it('5 удаа буруу оруулбал зөв кодыг ч 1 цаг хүлээлгэнэ', async () => {
    await smsOn();
    await ask();
    const code = lastCode();
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) expect((await verify(wrong)).status).toBe(400);
    const res = await verify(code);
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('too_many_attempts');
  });

  it('нэг төхөөрөмжөөс цагт 3-аас олон код хүсэхийг татгалзана', async () => {
    await smsOn();
    for (let i = 0; i < 3; i++) expect((await ask()).status).toBe(200);
    const res = await ask();
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('too_many_codes');
    expect(sms.sent).toHaveLength(3);
  });

  it('нэг өвчтөнд цагт 3-аас олон SMS илгээхгүй, хариу нь адилхан', async () => {
    await smsOn();
    for (const token of ['anon1', 'anon2', 'anon3']) await ask(PHONE, token);
    const fourth = await ask(PHONE, 'anon4');
    expect(fourth.status).toBe(200);
    expect(sms.sent).toHaveLength(3);
  });

  it('нэг утсанд олон үйлчлүүлэгч бүртгэлтэй бол код биш, ресепшн рүү хандахыг SMS-ээр хэлнэ', async () => {
    await smsOn();
    await ctx.db.update(patients).set({ phone: PHONE }).where(eq(patients.id, b.patient2));
    expect((await ask()).status).toBe(200);
    expect(sms.sent).toHaveLength(1);
    expect(sms.sent[0].text).toContain('ресепшн');
    expect(lastCode()).toBe('');
  });

  it('Google-ээр нэвтэрсэн эсвэл ажилтан утасны код хүсэхгүй', async () => {
    await smsOn();
    expect((await ask(PHONE, 'google')).status).toBe(409);
    expect((await ask(PHONE, 'reception')).status).toBe(409);
    expect(sms.sent).toHaveLength(0);
  });

  it('буруу утасны дугаарыг монголоор татгалзана', async () => {
    await smsOn();
    const res = await ask('123');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/[А-Яа-яӨөҮү]/);
  });
});
