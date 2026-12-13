import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, files } from '../../db/schema';
import { seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '10:00'));
  b = await seedBasics(ctx);
});

const createLink = (token = 'reception', patientId = b.patient1) =>
  ctx.as(token).post(`/api/patients/${patientId}/upload-links`).send({});
const send = (link: string, token = 'reception') =>
  ctx.as(token).post(`/api/upload-links/${link}/files`).attach('file', PNG, 'utas.png');

describe('Утаснаас QR-аар зураг оруулах', () => {
  it('ресепшн QR холбоос үүсгэж, нэвтэрсэн утаснаасаа өвчтөний картад зураг оруулна', async () => {
    const res = await createLink();
    expect(res.status).toBe(201);
    expect(res.body.path).toBe(`/staff/upload/${res.body.token}`);
    expect(res.body.expiresAt).toBe(localIso('2026-12-14', '10:15'));

    const info = await ctx.as('reception').get(`/api/upload-links/${res.body.token}`);
    expect(info.status).toBe(200);
    expect(info.body.patientName).toBe('Туршилт Бат');

    const sent = await send(res.body.token);
    expect(sent.status).toBe(201);
    const rows = await ctx.db.select().from(files).where(eq(files.patientId, b.patient1));
    expect(rows).toHaveLength(1);
    expect(rows[0].sharedWithPatient).toBe(false);
    const audit = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'upload_link.create'));
    expect(audit).toHaveLength(1);
  });

  it('хугацаа (15 минут) дууссан холбоосыг татгалзана', async () => {
    const { token } = (await createLink()).body;
    ctx.clock.current = new Date(localIso('2026-12-14', '10:16'));
    const res = await send(token);
    expect(res.status).toBe(410);
    expect(res.body.code).toBe('link_expired');
    expect((await ctx.as('reception').get(`/api/upload-links/${token}`)).status).toBe(410);
  });

  it('өөр ажилтан, нэвтрээгүй хүн, буруу холбоосыг татгалзана', async () => {
    const { token } = (await createLink()).body;
    expect((await send(token, 'admin')).status).toBe(403);
    expect((await ctx.api.post(`/api/upload-links/${token}/files`).attach('file', PNG, 'a.png')).status).toBe(401);
    expect((await send('x'.repeat(43))).status).toBe(404);
  });

  it('эмч өөрийн биш өвчтөнд холбоос үүсгэхгүй', async () => {
    expect((await createLink('doctor', b.patient2)).status).toBe(403);
  });
});
