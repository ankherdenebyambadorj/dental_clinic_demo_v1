import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { LiveHub, type LiveEvent } from '../../features/live/live.hub';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const hub = new LiveHub();
const ctx = createTestContext({ live: hub });
afterAll(() => ctx.close());
let b: Basics;
let events: LiveEvent[] = [];
let stop: () => void = () => undefined;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-15', '08:00'));
  b = await seedBasics(ctx);
  stop();
  events = [];
  stop = hub.subscribe((e) => events.push(e));
});

describe('Шууд шинэчлэл: сервер өөрчлөлтийг зарлана', () => {
  it('ресепшн цаг бүртгэхэд "appointments" өөрчлөлт зарлагдана, өгөгдөлгүй', async () => {
    await book(ctx, b, localIso('2026-12-15', '10:00'));
    expect(events.map((e) => e.area)).toEqual(['appointments']);
    expect(Object.keys(events[0] ?? {}).sort()).toEqual(['area', 'at']);
  });

  it('өвчтөн онлайнаар захиалахад ажилтнуудад зарлагдана', async () => {
    const res = await ctx.api
      .post('/api/public/bookings')
      .set('X-Forwarded-For', '10.9.0.1')
      .send({
        branchId: b.branchId,
        serviceId: b.filling,
        fullName: 'Онлайн Туршилт',
        phone: '88002201',
        doctorId: b.doctor,
        startsAt: localIso('2026-12-15', '11:00'),
      });
    expect(res.status).toBe(201);
    expect(events.map((e) => e.area)).toEqual(['public']);
  });

  it('татгалзсан өөрчлөлт болон зөвхөн унших хүсэлт зарлагдахгүй', async () => {
    const refused = await ctx.as('doctor').patch(`/api/team/staff/${b.doctor2}`).send({ fullName: 'Х' });
    expect(refused.status).toBe(403);
    expect((await ctx.as('reception').get('/api/appointments').query({ date: '2026-12-15' })).status).toBe(200);
    expect(events).toEqual([]);
  });
});

describe('Шууд шинэчлэл: /api/live урсгал', () => {
  let server: Server;
  let base = '';
  beforeEach(async () => {
    server = createApp({ ...ctx.deps, live: hub }).listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return () => new Promise<void>((r) => server.close(() => r()));
  });

  /** Opens the stream as `token`, waits for the first change event, then closes it. */
  async function nextChange(token: string, change: () => Promise<unknown>): Promise<string> {
    const abort = new AbortController();
    const res = await fetch(`${base}/api/live`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: abort.signal,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let text = '';
    await change();
    while (!text.includes('event: change')) {
      const { value, done } = await reader.read();
      if (done) break;
      text += decoder.decode(value);
    }
    abort.abort();
    return text;
  }

  it('ресепшний өөрчлөлтийг эмчийн нээлттэй дэлгэц (урсгал) хүлээн авна', async () => {
    const text = await nextChange('doctor', () => book(ctx, b, localIso('2026-12-15', '10:00')));
    expect(text).toContain('"area":"appointments"');
    expect(text).not.toContain('Туршилт');
  });

  it('админы өөрчлөлтийг ресепшн хүлээн авна', async () => {
    const text = await nextChange('reception', () =>
      ctx.as('admin').patch(`/api/team/staff/${b.doctor2}`).send({ phone: '88112233' }),
    );
    expect(text).toContain('"area":"team"');
  });

  it('нэвтрээгүй эсвэл өвчтөн урсгал нээж чадахгүй', async () => {
    expect((await fetch(`${base}/api/live`)).status).toBe(401);
    ctx.signIn('patient-live', {
      userId: '0f000000-0000-4000-8000-000000000001',
      email: 'p.live@example.com',
      emailVerified: true,
    });
    const patient = await fetch(`${base}/api/live`, { headers: { Authorization: 'Bearer patient-live' } });
    expect(patient.status).toBe(403);
  });
});
