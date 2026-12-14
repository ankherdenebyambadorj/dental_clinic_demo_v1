import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog } from '../../db/schema';
import { linkedPatient, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
  for (const token of ['grandma', 'stranger']) {
    ctx.signIn(token, { userId: randomUUID(), email: `${token}@example.com`, emailVerified: true });
  }
});

const createCode = async (token = 'reception', patientId = b.patient1) =>
  ctx.as(token).post(`/api/patients/${patientId}/link-code`).send({});
const redeem = (code: string, token = 'grandma') => ctx.as(token).post('/api/me/link-code').send({ code });

describe('Нэг удаагийн холбох код', () => {
  it('ресепшний код өвчтөнийг шууд холбоно, нэг л удаа ажиллана', async () => {
    const created = await createCode();
    expect(created.status).toBe(201);
    expect(created.body.code).toMatch(/^\d{8}$/);
    expect(new Date(created.body.expiresAt).getTime() - ctx.clock.current.getTime()).toBe(30 * 60_000);

    const res = await redeem(created.body.code);
    expect(res.status).toBe(200);
    const me = await ctx.as('grandma').get('/api/me');
    expect(me.body).toMatchObject({ kind: 'patient', status: 'linked', patient: { id: b.patient1 } });

    const again = await redeem(created.body.code, 'stranger');
    expect(again.status).toBe(400);
    expect(again.body.code).toBe('invalid_code');
    const audit = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'patient_link.code_redeem'));
    expect(audit).toHaveLength(1);
  });

  it('хугацаа дууссан код, шинэ код гарсны дараах хуучин кодыг татгалзана', async () => {
    const first = (await createCode()).body.code as string;
    const second = (await createCode()).body.code as string;
    expect((await redeem(first)).status).toBe(400);
    ctx.clock.current = new Date(localIso('2026-12-14', '08:31'));
    expect((await redeem(second)).status).toBe(400);
  });

  it('5 удаа буруу оролдвол 1 цаг хаана', async () => {
    const code = (await createCode()).body.code as string;
    for (let i = 0; i < 5; i += 1) expect((await redeem('00000000', 'stranger')).status).toBe(400);
    const blocked = await redeem(code, 'stranger');
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('too_many_attempts');
  });

  it('аль хэдийн холбогдсон бүртгэл, ажилтан код ашиглахгүй', async () => {
    const code = (await createCode()).body.code as string;
    await linkedPatient(ctx, 'linked', b.patient2);
    expect((await redeem(code, 'linked')).status).toBe(409);
    expect((await redeem(code, 'doctor')).status).toBe(409);
  });

  it('эмч код үүсгэх эрхгүй', async () => {
    expect((await createCode('doctor')).status).toBe(403);
  });
});
