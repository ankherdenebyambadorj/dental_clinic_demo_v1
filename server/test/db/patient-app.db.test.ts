import { eq } from 'drizzle-orm';
import { strFromU8, unzipSync } from 'fflate';
import type { Response } from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { fileAccessLog, treatmentPlans, treatmentSteps } from '../../db/schema';
import { book, linkedPatient, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;
let apptA: string;
let apptB: string;

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

/** Supertest collects binary bodies (PDF, ZIP) as a Buffer with this parser. */
const binary = (res: Response, cb: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

async function uploadFile(patientId: string, name: string, shared: boolean): Promise<string> {
  const res = await ctx.as('doctor').post(`/api/patients/${patientId}/files`).attach('file', PNG, name);
  const id = res.body.file.id as string;
  if (shared) await ctx.as('doctor').patch(`/api/files/${id}/share`).send({ shared: true });
  return id;
}

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
  await linkedPatient(ctx, 'patientA', b.patient1);
  await linkedPatient(ctx, 'patientB', b.patient2);
  apptA = await book(ctx, b, localIso('2026-12-16', '10:00'));
  apptB = await book(ctx, b, localIso('2026-12-16', '11:00'), { patientId: b.patient2 });
});

describe('Өвчтөн A нь өвчтөн B-ийн мэдээллийг дугаар сольж уншихгүй', () => {
  it('цагийн жагсаалтад зөвхөн өөрийн цаг', async () => {
    const res = await ctx.as('patientA').get('/api/me/appointments');
    expect(res.body.appointments.map((a: { id: string }) => a.id)).toEqual([apptA]);
  });

  it("B-ийн цагийг цуцлах, солих, сул цаг асуухад 'олдсонгүй' гэнэ", async () => {
    expect((await ctx.as('patientA').post(`/api/me/appointments/${apptB}/cancel`).send({})).status).toBe(404);
    const move = await ctx
      .as('patientA')
      .post(`/api/me/appointments/${apptB}/move`)
      .send({ startsAt: localIso('2026-12-17', '10:00') });
    expect(move.status).toBe(404);
    const times = await ctx.as('patientA').get(`/api/me/available-times?date=2026-12-17&appointmentId=${apptB}`);
    expect(times.status).toBe(404);
    const own = await ctx.as('patientA').get(`/api/me/available-times?date=2026-12-17&appointmentId=${apptA}`);
    expect(own.status).toBe(200);
  });

  it('B-д хуваалцсан файлыг A харах, татах боломжгүй, B өөрөө чадна', async () => {
    const fileB = await uploadFile(b.patient2, 'b-xray.png', true);
    for (const mode of ['view', 'download']) {
      expect((await ctx.as('patientA').get(`/api/me/files/${fileB}/link?mode=${mode}`)).status).toBe(404);
    }
    expect((await ctx.as('patientA').get('/api/me/files')).body.files).toEqual([]);
    expect((await ctx.as('patientB').get(`/api/me/files/${fileB}/link?mode=view`)).status).toBe(200);
  });

  it('query-д patientId өгсөн ч өөрийн эмчилгээг л буцаана', async () => {
    const [planB] = await ctx.db
      .insert(treatmentPlans)
      .values({ patientId: b.patient2, doctorId: b.doctor, title: 'B төлөвлөгөө', status: 'active' })
      .returning();
    await ctx.db.insert(treatmentSteps).values({ planId: planB.id, serviceId: b.filling, tooth: 16 });
    const res = await ctx.as('patientA').get(`/api/me/treatment?patientId=${b.patient2}`);
    expect(res.status).toBe(200);
    expect(res.body.plans).toEqual([]);
    expect((await ctx.as('patientB').get('/api/me/treatment')).body.plans[0].title).toBe('B төлөвлөгөө');
  });

  it('ZIP-д зөвхөн өөрийн өгөгдөл, өөрт хуваалцсан файл орно', async () => {
    await uploadFile(b.patient2, 'b-xray.png', true);
    await uploadFile(b.patient1, 'a-hidden.png', false);
    await uploadFile(b.patient1, 'a-xray.png', true);
    const res = await ctx.as('patientA').get('/api/me/export.zip').buffer(true).parse(binary);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/zip');
    const zip = unzipSync(new Uint8Array(res.body as Buffer));
    expect(Object.keys(zip).sort()).toEqual(['data.json', 'files/01_a-xray.png']);
    const data = strFromU8(zip['data.json']);
    expect(data).toContain('Туршилт Бат');
    expect(data).not.toContain('Туршилт Сараа');
    expect(data).not.toContain(apptB);
    expect(data).not.toContain('ДОТООД ТЭМДЭГЛЭЛ');
  });

  it('хуваалцаагүй (нуусан) файл жагсаалтад гарахгүй, холбоос татгалзаж, бүртгэл үүсэхгүй', async () => {
    const hidden = await uploadFile(b.patient1, 'hidden.png', false);
    expect((await ctx.as('patientA').get('/api/me/files')).body.files).toEqual([]);
    for (const mode of ['view', 'download']) {
      const res = await ctx.as('patientA').get(`/api/me/files/${hidden}/link?mode=${mode}`);
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('not_found');
    }
    const log = await ctx.db.select().from(fileAccessLog).where(eq(fileAccessLog.fileId, hidden));
    expect(log).toEqual([]);
  });

  it('баталгаажаагүй бүртгэл эмчилгээ, ZIP, PDF авахгүй', async () => {
    const { patientAccounts } = await import('../../db/schema');
    const { randomUUID } = await import('node:crypto');
    const authUserId = randomUUID();
    ctx.signIn('pending', { userId: authUserId, email: 'pending@example.com', emailVerified: true });
    await ctx.db.insert(patientAccounts).values({ authUserId, phone: '99110011', status: 'pending' });
    for (const url of ['/api/me/treatment', '/api/me/export.zip', '/api/me/treatment-summary.pdf', '/api/me/rules']) {
      const res = await ctx.as('pending').get(url);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('link_pending');
    }
  });
});

describe('Цуцлах, солих цонх: аппын товч ба сервер нэг дүрмээр (Prompt 2)', () => {
  const actionsOf = async (id: string) =>
    (await ctx.as('patientA').get('/api/me/appointments')).body.appointments.find((a: { id: string }) => a.id === id)
      .actions;

  it('24+ цаг: "free" гэж харуулж, шалтгаангүй цуцална', async () => {
    const id = await book(ctx, b, localIso('2026-12-15', '09:00'));
    const actions = await actionsOf(id);
    expect(actions).toMatchObject({ cancel: 'free', move: 'allowed', freeUntil: localIso('2026-12-14', '09:00') });
    expect(actions.note).toBe('2026.12.14 09:00 хүртэл чөлөөтэй цуцалж, сольж болно.');
    const res = await ctx.as('patientA').post(`/api/me/appointments/${id}/cancel`).send({});
    expect(res.body.appointment).toMatchObject({ status: 'cancelled', lateCancel: false });
  });

  it('2-24 цаг: шалтгаан шаардаж, "Оройтсон цуцлалт" болно; солихыг татгалзана', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '15:00'));
    expect(await actionsOf(id)).toMatchObject({ cancel: 'with_reason', move: 'call_reception' });
    const move = await ctx
      .as('patientA')
      .post(`/api/me/appointments/${id}/move`)
      .send({ startsAt: localIso('2026-12-16', '15:00') });
    expect(move.body.code).toBe('reception_only');
    expect((await ctx.as('patientA').post(`/api/me/appointments/${id}/cancel`).send({})).body.code).toBe(
      'reason_required',
    );
    await ctx.as('patientA').post(`/api/me/appointments/${id}/cancel`).send({ reason: 'Ажил гарсан' });
    const after = (await ctx.as('patientA').get('/api/me/appointments')).body.appointments.find(
      (a: { id: string }) => a.id === id,
    );
    expect(after).toMatchObject({ status: 'cancelled', lateCancel: true, actions: { cancel: 'none', move: 'none' } });
  });

  it('2 цагаас бага: зөвхөн ресепшн, сервер ч татгалзана', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '09:30'));
    expect(await actionsOf(id)).toMatchObject({ cancel: 'call_reception', move: 'call_reception' });
    const res = await ctx.as('patientA').post(`/api/me/appointments/${id}/cancel`).send({ reason: 'x' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('call_reception');
  });

  it('2 удаа сольсны дараа "солих" товч ресепшн рүү шилжинэ', async () => {
    const move = (at: string) =>
      ctx
        .as('patientA')
        .post(`/api/me/appointments/${apptA}/move`)
        .send({ startsAt: localIso('2026-12-17', at) });
    expect((await move('10:00')).status).toBe(200);
    expect((await move('11:00')).status).toBe(200);
    expect(await actionsOf(apptA)).toMatchObject({ cancel: 'free', move: 'call_reception' });
    expect((await move('12:00')).body.code).toBe('max_moves');
  });

  it('админ тоог өөрчилбөл (72 цаг) товч ба сервер хоёул шинэ тоог дагана', async () => {
    await ctx.as('admin').patch('/api/settings').send({ freeHours: 72, lockHours: 3 });
    expect(await actionsOf(apptA)).toMatchObject({ cancel: 'with_reason' });
    expect((await ctx.as('patientA').post(`/api/me/appointments/${apptA}/cancel`).send({})).body.code).toBe(
      'reason_required',
    );
  });
});
