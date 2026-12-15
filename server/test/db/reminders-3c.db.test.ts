import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { patients, pushSubscriptions, settings, smsLog } from '../../db/schema';
import { FakeSmsGateway } from '../../integrations/sms';
import { FakePushGateway } from '../../integrations/webpush';
import { zonedToUtc } from '../../lib/time';
import { book, linkedPatient, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const sms = new FakeSmsGateway();
const push = new FakePushGateway();
const ctx = createTestContext({ sms, push });
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  b = await seedBasics(ctx);
  sms.sent.length = 0;
  push.sent.length = 0;
  ctx.clock.current = zonedToUtc('2026-12-14', 8 * 60);
});

const run = () => ctx.as('admin').post('/api/admin/reminders/run').send({});
const smsOn = (extra: object = {}) =>
  ctx.db.update(settings).set({ smsEnabled: true, smsSendTime: '10:00', smsPrice: 30, ...extra });

describe('SMS сануулга (1 өдрийн өмнө)', () => {
  it('илгээх цагт маргаашийн баталгаажсан цагт загвараар нэг удаа SMS илгээж, бүртгэнэ', async () => {
    await smsOn();
    await book(ctx, b, localIso('2026-12-15', '10:00'));
    ctx.clock.current = zonedToUtc('2026-12-14', 10 * 60 + 5);
    expect((await run()).body.sms).toBe(1);
    expect(sms.sent).toHaveLength(1);
    expect(sms.sent[0].to).toBe('99110011');
    expect(sms.sent[0].text).toContain('2026.12.15');
    expect(sms.sent[0].text).toContain('10:00');
    await run();
    expect(sms.sent).toHaveLength(1);
    const [log] = await ctx.db.select().from(smsLog);
    expect(log).toMatchObject({ status: 'sent', price: 30 });
    expect(log.segments).toBeGreaterThan(0);
  });

  it('илгээх цагаас өмнө, унтраалттай, татгалзсан өвчтөнд, цуцалсан цагт SMS илгээхгүй', async () => {
    const id = await book(ctx, b, localIso('2026-12-15', '10:00'));
    await book(ctx, b, localIso('2026-12-15', '11:00'), {
      patientId: b.patient2,
      roomId: b.room2,
      doctorId: b.doctor2,
    });
    ctx.clock.current = zonedToUtc('2026-12-14', 10 * 60 + 5);
    await run();
    expect(sms.sent).toHaveLength(0);
    await smsOn({ smsSendTime: '12:00' });
    await run();
    expect(sms.sent).toHaveLength(0);
    await smsOn();
    await ctx.db.update(patients).set({ smsOptOut: true }).where(eq(patients.id, b.patient2));
    await ctx.as('reception').post(`/api/appointments/${id}/cancel`).send({ reason: 'Өвчтөн цуцалсан' });
    await run();
    expect(sms.sent).toHaveLength(0);
  });

  it('өвчтөн аппаас, ресепшн картаас SMS-ээс татгалзана; эмч өөрчлөх эрхгүй', async () => {
    await linkedPatient(ctx, 'pat1', b.patient1);
    expect((await ctx.as('pat1').patch('/api/me/sms').send({ enabled: false })).status).toBe(200);
    expect((await ctx.as('pat1').get('/api/me/sms')).body.enabled).toBe(false);
    expect((await ctx.as('reception').patch(`/api/patients/${b.patient2}/sms`).send({ enabled: false })).status).toBe(
      200,
    );
    const [p2] = await ctx.db.select().from(patients).where(eq(patients.id, b.patient2));
    expect(p2.smsOptOut).toBe(true);
    expect((await ctx.as('doctor').patch(`/api/patients/${b.patient2}/sms`).send({ enabled: true })).status).toBe(403);
  });

  it('сарын SMS-ийн тоо, зардлыг админ харна; ресепшн харах эрхгүй', async () => {
    await smsOn();
    await book(ctx, b, localIso('2026-12-15', '10:00'));
    ctx.clock.current = zonedToUtc('2026-12-14', 10 * 60 + 5);
    await run();
    const res = await ctx.as('admin').get('/api/sms-log/summary?month=2026-12');
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(1);
    expect(res.body.cost).toBe(30 * res.body.segments);
    expect((await ctx.as('reception').get('/api/sms-log/summary?month=2026-12')).status).toBe(403);
  });

  it('буруу илгээх цаг, хэт урт загварыг татгалзана', async () => {
    expect((await ctx.as('admin').patch('/api/settings').send({ smsSendTime: '25:00' })).status).toBe(400);
    expect(
      (
        await ctx
          .as('admin')
          .patch('/api/settings')
          .send({ smsTemplate: 'а'.repeat(400) })
      ).status,
    ).toBe(400);
    expect((await ctx.as('admin').patch('/api/settings').send({ smsSendTime: '09:30', smsEnabled: true })).status).toBe(
      200,
    );
  });
});

describe('Web push (/app)', () => {
  const sub = (endpoint: string) => ({ endpoint, keys: { p256dh: 'BPubKeyFake', auth: 'authFake' } });

  it('өвчтөн бүртгүүлж, цаг ойртоход нэг удаа мэдэгдэл авна; алга болсон бүртгэлийг хасна', async () => {
    await linkedPatient(ctx, 'pat1', b.patient1);
    await ctx.db.update(settings).set({ pushEnabled: true, pushLeadMinutes: 120 });
    const config = await ctx.as('pat1').get('/api/me/push-config');
    expect(config.body).toMatchObject({ enabled: true, publicKey: push.publicKey });
    expect(
      (await ctx.as('pat1').post('/api/me/push-subscriptions').send(sub('https://push.example.com/a'))).status,
    ).toBe(201);
    expect(
      (await ctx.as('pat1').post('/api/me/push-subscriptions').send(sub('https://push.example.com/gone'))).status,
    ).toBe(201);
    push.gone.add('https://push.example.com/gone');
    await book(ctx, b, localIso('2026-12-14', '09:30'));
    await run();
    expect(push.sent).toEqual(['https://push.example.com/a']);
    await run();
    expect(push.sent).toHaveLength(1);
    const rows = await ctx.db.select().from(pushSubscriptions);
    expect(rows.find((r) => r.endpoint.endsWith('/gone'))?.revokedAt).not.toBeNull();
  });

  it('унтраалттай үед мэдэгдэл илгээхгүй; хол байгаа цагт илгээхгүй; бусдын бүртгэлийг хасаж чадахгүй', async () => {
    await linkedPatient(ctx, 'pat1', b.patient1);
    await linkedPatient(ctx, 'pat2', b.patient2);
    expect((await ctx.as('pat1').get('/api/me/push-config')).body.enabled).toBe(false);
    await ctx.as('pat1').post('/api/me/push-subscriptions').send(sub('https://push.example.com/a'));
    await book(ctx, b, localIso('2026-12-14', '09:30'));
    await run();
    expect(push.sent).toHaveLength(0);
    await ctx.db.update(settings).set({ pushEnabled: true, pushLeadMinutes: 15 });
    await run();
    expect(push.sent).toHaveLength(0);
    await ctx.as('pat2').post('/api/me/push-subscriptions/remove').send({ endpoint: 'https://push.example.com/a' });
    const [row] = await ctx.db.select().from(pushSubscriptions);
    expect(row.revokedAt).toBeNull();
  });
});
