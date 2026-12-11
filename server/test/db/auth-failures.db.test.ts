import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AuthUnavailableError, type AuthVerifier, type VerifiedIdentity } from '../../auth/verifier';
import { staff } from '../../db/schema';
import { ADMIN_EMAIL, createTestContext, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
beforeEach(() => resetDb(ctx.db));

/** A verifier whose behaviour each test chooses. */
class ScriptedVerifier implements AuthVerifier {
  constructor(private readonly run: () => Promise<VerifiedIdentity | null>) {}
  verify(): Promise<VerifiedIdentity | null> {
    return this.run();
  }
}

function appWith(run: () => Promise<VerifiedIdentity | null>, authTimeoutMs = 200) {
  const c = createTestContext({ verifier: new ScriptedVerifier(run), authTimeoutMs });
  return c;
}

describe('Нэвтрэлт шалгах үед алдаа гарвал JSON хариу буцаана', () => {
  it('токен шалгагч алдаа шидвэл 503 ба монгол мессеж', async () => {
    const c = appWith(async () => {
      throw new TypeError('fetch failed');
    });
    const res = await c.api.get('/api/me').set('Authorization', 'Bearer x');
    await c.close();
    expect(res.status).toBe(503);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.body.code).toBe('auth_unavailable');
    expect(res.body.message).toMatch(/дахин/);
  });

  it('Supabase хүрэхгүй бол (AuthUnavailableError) 503, гаргаж хаяхгүй', async () => {
    const c = appWith(async () => {
      throw new AuthUnavailableError('status 500');
    });
    const res = await c.api.get('/api/me').set('Authorization', 'Bearer x');
    await c.close();
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('auth_unavailable');
  });

  it('токен шалгагч хариу өгөхгүй удвал хүсэлт өлгөөтэй үлдэхгүй, 503 буцаана', async () => {
    const c = appWith(() => new Promise(() => {}), 100);
    const started = Date.now();
    const res = await c.api.get('/api/me').set('Authorization', 'Bearer x').timeout(5000);
    await c.close();
    expect(Date.now() - started).toBeLessThan(3000);
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('auth_unavailable');
  });

  it('хүчинтэй токен бол хэвийн 200 (зөвшөөрөгдсөн тохиолдол)', async () => {
    const identity = { userId: randomUUID(), email: ADMIN_EMAIL, emailVerified: true };
    const c = appWith(async () => identity);
    const res = await c.api.get('/api/me').set('Authorization', 'Bearer x');
    await c.close();
    expect(res.status).toBe(200);
    expect(res.body.kind).toBe('staff');
  });
});

describe('Анхны админ: зэрэг ирсэн хүсэлтүүд', () => {
  it('нэвтэрсний дараа зэрэг ирсэн /api/me бүгд админ гэж хариулна', async () => {
    const identity = { userId: randomUUID(), email: ADMIN_EMAIL, emailVerified: true };
    ctx.signIn('owner', identity);
    const results = await Promise.all([1, 2, 3, 4].map(() => ctx.as('owner').get('/api/me')));
    for (const res of results) {
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ kind: 'staff', staff: { role: 'admin' } });
    }
    const admins = await ctx.db.select().from(staff).where(eq(staff.role, 'admin'));
    expect(admins).toHaveLength(1);
  });

  it('өөр хэрэглэгч зэрэг орж ирсэн ч админ болохгүй (татгалзах тохиолдол)', async () => {
    ctx.signIn('owner', { userId: randomUUID(), email: ADMIN_EMAIL, emailVerified: true });
    ctx.signIn('other', { userId: randomUUID(), email: 'other@example.com', emailVerified: true });
    const [a, b] = await Promise.all([ctx.as('owner').get('/api/me'), ctx.as('other').get('/api/me')]);
    expect(a.body.kind).toBe('staff');
    expect(b.body.kind).toBe('none');
  });
});
