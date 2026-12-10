import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, fileAccessLog, patientAccounts } from '../../db/schema';
import { book, linkedPatient, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const FAKE_JPG = Buffer.from('<html>not an image</html>');

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
  await book(ctx, b, localIso('2026-12-14', '10:00'));
});

const upload = (token: string, data: Buffer, name: string, patientId = b.patient1) =>
  ctx.as(token).post(`/api/patients/${patientId}/files`).attach('file', data, name);

describe('Файл (дүрэм 6)', () => {
  it('ресепшн PNG оруулна, хуваалцаагүй төлөвтэй, хувийн bucket-д хадгална', async () => {
    const res = await upload('reception', PNG, 'xray.png');
    expect(res.status).toBe(201);
    expect(res.body.file).toMatchObject({ mimeType: 'image/png', sharedWithPatient: false });
    const keys = [...ctx.storage.objects.keys()];
    expect(keys).toHaveLength(1);
    expect(keys[0].startsWith('patient-files/')).toBe(true);
  });

  it('жинхэнэ төрөл нь зураг биш .jpg файлыг татгалзана', async () => {
    const res = await upload('reception', FAKE_JPG, 'photo.jpg');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('file_type');
  });

  it('20MB-аас том файлыг татгалзана', async () => {
    const big = Buffer.alloc(20 * 1024 * 1024 + 1);
    PNG.copy(big);
    const res = await upload('reception', big, 'big.png');
    expect(res.status).toBe(413);
    expect(res.body.code).toBe('file_too_large');
  });

  it('ресепшн хуваалцах эрхгүй, эмч ба админ хуваалцана', async () => {
    const id = (await upload('doctor', PNG, 'a.png')).body.file.id;
    expect((await ctx.as('reception').patch(`/api/files/${id}/share`).send({ shared: true })).status).toBe(403);
    expect((await ctx.as('doctor').patch(`/api/files/${id}/share`).send({ shared: true })).status).toBe(200);
    expect((await ctx.as('admin').patch(`/api/files/${id}/share`).send({ shared: false })).status).toBe(200);
    const audits = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'file.share'));
    expect(audits).toHaveLength(2);
  });

  it('гарын үсэгтэй холбоос 5 минутын хугацаатай, харах/татах бүрийг бүртгэнэ', async () => {
    const id = (await upload('doctor', PNG, 'a.png')).body.file.id;
    const view = await ctx.as('doctor').get(`/api/files/${id}/link?mode=view`);
    expect(view.status).toBe(200);
    expect(view.body.expiresIn).toBe(300);
    expect(view.body.url).toContain('expires_in=300');
    await ctx.as('doctor').get(`/api/files/${id}/link?mode=download`);
    const log = await ctx.db.select().from(fileAccessLog);
    expect(log.map((l) => l.action).sort()).toEqual(['download', 'view']);
    const audits = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'file.download'));
    expect(audits).toHaveLength(1);
  });

  it('өвчтөн зөвхөн хуваалцсан файлаа харна', async () => {
    await linkedPatient(ctx, 'patient', b.patient1);
    const hidden = (await upload('doctor', PNG, 'hidden.png')).body.file.id;
    const shared = (await upload('doctor', PNG, 'shared.png')).body.file.id;
    await ctx.as('doctor').patch(`/api/files/${shared}/share`).send({ shared: true });

    const list = await ctx.as('patient').get('/api/me/files');
    expect(list.body.files.map((f: { id: string }) => f.id)).toEqual([shared]);
    expect((await ctx.as('patient').get(`/api/me/files/${hidden}/link?mode=view`)).status).toBe(404);
    expect((await ctx.as('patient').get(`/api/me/files/${shared}/link?mode=view`)).status).toBe(200);
  });

  it('баталгаажаагүй өвчтөний бүртгэл файл харахгүй', async () => {
    const authUserId = randomUUID();
    ctx.signIn('pending', { userId: authUserId, email: 'p@example.com', emailVerified: true });
    await ctx.db.insert(patientAccounts).values({ authUserId, phone: '99110011', status: 'pending' });
    const res = await ctx.as('pending').get('/api/me/files');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('link_pending');
  });

  it('өөр эмчийн өвчтөнд эмч файл оруулахгүй', async () => {
    expect((await upload('doctor2', PNG, 'a.png')).status).toBe(403);
  });
});
