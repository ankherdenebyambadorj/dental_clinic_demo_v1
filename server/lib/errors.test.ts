import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler, responseDeadline, TIMEOUT_MESSAGE } from './errors';
import { safePath } from './log';

function appWith(setup: (app: express.Express) => void) {
  const app = express();
  app.use(responseDeadline(100));
  setup(app);
  app.use(errorHandler);
  return app;
}

describe('API алдааны хариу', () => {
  it('хариугүй өлгөөтэй хүсэлтэд 503 JSON монгол мессеж', async () => {
    const app = appWith((a) => a.get('/hang', () => {}));
    const res = await request(app).get('/hang');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ code: 'timeout', message: TIMEOUT_MESSAGE });
  });

  it('хурдан хариулсан хүсэлтэд хугацаа нөлөөлөхгүй', async () => {
    const app = appWith((a) => a.get('/ok', (_req, res) => void res.json({ ok: true })));
    const res = await request(app).get('/ok');
    expect(res.status).toBe(200);
  });

  it('үл мэдэгдэх алдаанд 500 JSON монгол мессеж, процесс зогсохгүй', async () => {
    const app = appWith((a) =>
      a.get('/boom', () => {
        throw new Error('boom');
      }),
    );
    const res = await request(app).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body.code).toBe('internal');
    expect(res.body.message).toMatch(/дахин оролдоно уу/);
    expect((await request(app).get('/boom')).status).toBe(500);
  });
});

describe('Лог', () => {
  it('замаас query болон дугаарыг хасна', () => {
    expect(safePath('/api/patients/0d3a6a5e-1111-4111-8111-111111111111?q=Бат')).toBe('/api/patients/:id');
  });
});
