import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuthUnavailableError, SupabaseAuthVerifier } from './verifier';

/** A tiny stand-in for Supabase Auth's GET /auth/v1/user. */
let server: Server;
let url = '';
const seenApiKeys: string[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    seenApiKeys.push(String(req.headers.apikey ?? ''));
    const token = (req.headers.authorization ?? '').replace('Bearer ', '');
    if (token === 'slow') return; // never answers: the verifier must give up on its own
    if (token === 'good') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          id: '11111111-1111-4111-8111-111111111111',
          email: 'Owner@Example.com',
          email_confirmed_at: '2026-12-01T00:00:00Z',
          app_metadata: { provider: 'google' },
          identities: [{ provider: 'google' }],
        }),
      );
    } else if (token === 'anon') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ id: '22222222-2222-4222-8222-222222222222', is_anonymous: true, app_metadata: {} }));
    } else if (token === 'boom') {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ message: 'internal' }));
    } else {
      res.writeHead(401, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ code: 401, error_code: 'bad_jwt', msg: 'invalid JWT' }));
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(
  () =>
    new Promise<void>((r) => {
      server.closeAllConnections();
      server.close(() => r());
    }),
);

const verifier = () => new SupabaseAuthVerifier({ url, publishableKey: 'sb_publishable_test', secretKey: 'x' });

describe('Supabase токен шалгагч (шинэ sb_publishable_ түлхүүр)', () => {
  it('хүчинтэй токенд Google хэрэглэгчийг буцаана', async () => {
    const id = await verifier().verify('good');
    expect(id).toEqual({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'owner@example.com',
      emailVerified: true,
    });
    expect(seenApiKeys.at(-1)).toBe('sb_publishable_test');
  });

  it('нэрээ нууцалсан (anonymous) хэрэглэгчийг и-мэйлгүй, баталгаагүй гэж буцаана: ажилтан болж чадахгүй', async () => {
    expect(await verifier().verify('anon')).toEqual({
      userId: '22222222-2222-4222-8222-222222222222',
      email: '',
      emailVerified: false,
      anonymous: true,
    });
  });

  it('хүчингүй токенд null (401 болно)', async () => {
    expect(await verifier().verify('bad')).toBeNull();
  });

  it('Supabase 5xx буцаавал AuthUnavailableError шидэнэ (гаргаж хаяхгүй)', async () => {
    await expect(verifier().verify('boom')).rejects.toBeInstanceOf(AuthUnavailableError);
  });

  it('Supabase хүрэхгүй бол AuthUnavailableError шидэнэ', async () => {
    const v = new SupabaseAuthVerifier({
      url: 'http://127.0.0.1:1',
      publishableKey: 'sb_publishable_x',
      secretKey: 'x',
    });
    await expect(v.verify('good')).rejects.toBeInstanceOf(AuthUnavailableError);
  });
});

describe('Supabase токен шалгагч: гадагш хүсэлт хязгаартай хугацаатай', () => {
  it('Supabase хариу өгөхгүй бол хугацаа дуусахад AuthUnavailableError шидэж, хүсэлтийг таслана', async () => {
    const v = new SupabaseAuthVerifier(
      { url, publishableKey: 'sb_publishable_test', secretKey: 'x' },
      { timeoutMs: 200 },
    );
    const started = Date.now();
    await expect(v.verify('slow')).rejects.toBeInstanceOf(AuthUnavailableError);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('хугацаа хэтрээгүй бол хэвийн хариулна (зөвшөөрөгдсөн тохиолдол)', async () => {
    const v = new SupabaseAuthVerifier(
      { url, publishableKey: 'sb_publishable_test', secretKey: 'x' },
      { timeoutMs: 2000 },
    );
    await expect(v.verify('good')).resolves.toMatchObject({ emailVerified: true });
  });
});
