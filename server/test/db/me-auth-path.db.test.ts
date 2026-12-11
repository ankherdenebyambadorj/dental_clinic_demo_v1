import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AuthUnavailableError, type AuthVerifier, type VerifiedIdentity } from '../../auth/verifier';
import { staff } from '../../db/schema';
import { TEST_DATABASE_URL } from '../global-setup';
import { ADMIN_EMAIL, createTestContext, resetDb, type TestContext } from '../harness';

/**
 * The production failure: a valid Supabase token on GET /api/me never got an answer.
 * Every case here must answer JSON within a bounded time and leave the server usable.
 */
const BOUND_MS = 3000;

const ctx = createTestContext();
afterAll(() => ctx.close());
beforeEach(() => resetDb(ctx.db));

class ScriptedVerifier implements AuthVerifier {
  constructor(private readonly run: () => Promise<VerifiedIdentity | null>) {}
  verify(): Promise<VerifiedIdentity | null> {
    return this.run();
  }
}

const admin = (): VerifiedIdentity => ({ userId: randomUUID(), email: ADMIN_EMAIL, emailVerified: true });

async function timedMe(c: TestContext, token = 'valid-looking-token') {
  const started = Date.now();
  const res = await c
    .as(token)
    .get('/api/me')
    .timeout(BOUND_MS + 2000);
  return { res, ms: Date.now() - started };
}

function expectJsonAnswer(res: { headers: Record<string, string>; body: { code?: unknown; message?: unknown } }) {
  expect(res.headers['content-type']).toContain('application/json');
}

describe('/api/me хүчинтэй токентой: хязгаартай хугацаанд JSON хариу', () => {
  it('(a) админ хараахан үгүй үед ADMIN_EMAIL анхны админ болно', async () => {
    ctx.signIn('valid-looking-token', admin());
    const { res, ms } = await timedMe(ctx);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ kind: 'staff', staff: { role: 'admin', email: ADMIN_EMAIL } });
    expect(ms).toBeLessThan(BOUND_MS);
  });

  it('(b) байгаа админ дахин нэвтрэхэд админ хэвээр', async () => {
    const identity = admin();
    await ctx.db
      .insert(staff)
      .values({ email: ADMIN_EMAIL, authUserId: identity.userId, role: 'admin', fullName: 'Туршилтын Админ' });
    ctx.signIn('valid-looking-token', identity);
    const { res, ms } = await timedMe(ctx);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ kind: 'staff', staff: { role: 'admin', fullName: 'Туршилтын Админ' } });
    expect(ms).toBeLessThan(BOUND_MS);
  });

  it('(b2) идэвхтэй админ байхад ADMIN_EMAIL өөр хэрэглэгч бол админ болохгүй (татгалзах)', async () => {
    await ctx.db
      .insert(staff)
      .values({ email: 'first@example.com', authUserId: randomUUID(), role: 'admin', fullName: 'Анхны' });
    ctx.signIn('valid-looking-token', admin());
    const { res } = await timedMe(ctx);
    expect(res.status).toBe(200);
    expect(res.body.kind).toBe('none');
  });

  it('(c) ажилтан биш хэрэглэгч "none" авна', async () => {
    ctx.signIn('valid-looking-token', { userId: randomUUID(), email: 'stranger@example.com', emailVerified: true });
    const { res, ms } = await timedMe(ctx);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ kind: 'none', email: 'stranger@example.com' });
    expect(ms).toBeLessThan(BOUND_MS);
  });

  it('(d1) шалгагч алдаа шидвэл 503 монгол мессеж', async () => {
    const c = createTestContext({
      verifier: new ScriptedVerifier(() => Promise.reject(new AuthUnavailableError('TimeoutError'))),
    });
    const { res, ms } = await timedMe(c);
    await c.close();
    expect(res.status).toBe(503);
    expectJsonAnswer(res);
    expect(res.body.message).toMatch(/дахин оролдоно уу/);
    expect(ms).toBeLessThan(BOUND_MS);
  });

  it('(d2) шалгагч хэзээ ч хариулахгүй бол хугацаа дуусахад 503', async () => {
    const c = createTestContext({ verifier: new ScriptedVerifier(() => new Promise(() => {})), authTimeoutMs: 300 });
    const { res, ms } = await timedMe(c);
    await c.close();
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('auth_unavailable');
    expect(ms).toBeLessThan(BOUND_MS);
  });
});

describe('/api/me: нэвтрэлтийн замын DB хүсэлт өлгөөтэй үлдэхгүй', () => {
  it('анхны админы түгжээг өөр холболт барьж байвал 503 монгол мессеж, дараа нь хэвийн', async () => {
    const c = createTestContext({ authDbTimeoutMs: 300 });
    const holder = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await holder.connect();
    await holder.query('begin');
    await holder.query("select pg_advisory_xact_lock(hashtext('dental.first_admin'))");
    try {
      c.signIn('valid-looking-token', admin());
      const { res, ms } = await timedMe(c);
      expect(res.status).toBe(503);
      expectJsonAnswer(res);
      expect(res.body.code).toBe('auth_busy');
      expect(res.body.message).toMatch(/дахин оролдоно уу/);
      expect(ms).toBeLessThan(BOUND_MS);
    } finally {
      await holder.query('rollback');
      await holder.end();
    }
    // The pool is still healthy: the same request now succeeds.
    const { res } = await timedMe(c);
    await c.close();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ kind: 'staff', staff: { role: 'admin' } });
  });

  it('нэвтэрсний дараа олон /api/me зэрэг ирсэн ч бүгд JSON-оор хариулна, админ нэг л үүснэ', async () => {
    ctx.signIn('valid-looking-token', admin());
    const started = Date.now();
    const results = await Promise.all(Array.from({ length: 40 }, () => ctx.as('valid-looking-token').get('/api/me')));
    expect(Date.now() - started).toBeLessThan(BOUND_MS * 2);
    for (const res of results) {
      expect(res.status).toBe(200);
      expect(res.body.kind).toBe('staff');
    }
    const admins = await ctx.db.select().from(staff);
    expect(admins).toHaveLength(1);
  });
});
