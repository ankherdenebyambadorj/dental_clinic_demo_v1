import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, files, patients, settings } from '../../db/schema';
import { book, linkedPatient, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;
let child: string;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
  const [row] = await ctx.db
    .insert(patients)
    .values({ fullName: 'Туршилт Хүүхэд', phone: '99110099', birthDate: '2018-03-01' })
    .returning();
  child = row.id;
});

const audits = async (action: string) => ctx.db.select().from(auditLog).where(eq(auditLog.action, action));

/** Reception links the child to patient 1 (the parent); returns the link id. */
async function linkChild(): Promise<string> {
  const res = await ctx.as('reception').post(`/api/patients/${b.patient1}/family`).send({ childId: child });
  expect(res.status).toBe(201);
  return res.body.link.id as string;
}

/** A finished visit of `patientId` with doctor 1 at 10:00; returns the visit id. */
async function finishedVisit(patientId: string): Promise<string> {
  const appointmentId = await book(ctx, b, localIso('2026-12-14', '10:00'), { patientId });
  ctx.clock.current = new Date(localIso('2026-12-14', '09:55'));
  await ctx.as('reception').post(`/api/appointments/${appointmentId}/arrive`);
  const visitId = (await ctx.as('doctor').post('/api/visits').send({ appointmentId })).body.visit.id as string;
  ctx.clock.current = new Date(localIso('2026-12-14', '10:40'));
  expect((await ctx.as('reception').post(`/api/visits/${visitId}/finish`).send({})).status).toBe(200);
  return visitId;
}

describe('Гэр бүл: эцэг эх хүүхдийнхээ мэдээллийг харна', () => {
  it('ресепшн хүүхдийг холбоно; эцэг эх нэг нэвтрэлтээр хүүхдийнхээ цаг, файлыг харна', async () => {
    await linkChild();
    expect(await audits('family.link')).toHaveLength(1);
    const staffView = await ctx.as('reception').get(`/api/patients/${b.patient1}/family`);
    expect(staffView.body.children).toEqual([expect.objectContaining({ fullName: 'Туршилт Хүүхэд' })]);
    expect((await ctx.as('reception').get(`/api/patients/${child}/family`)).body.parents).toHaveLength(1);

    await book(ctx, b, localIso('2026-12-15', '11:00'), { patientId: child });
    const [file] = await ctx.db
      .insert(files)
      .values({
        patientId: child,
        storagePath: 'patients/child/x.png',
        mimeType: 'image/png',
        sizeBytes: 10,
        originalName: 'xray.png',
        uploadedBy: b.doctor,
        sharedWithPatient: true,
      })
      .returning();
    await ctx.storage.upload('patient-files', 'patients/child/x.png', Buffer.from('x'), 'image/png');

    await linkedPatient(ctx, 'parent', b.patient1);
    const list = await ctx.as('parent').get('/api/me/family');
    expect(list.body.children).toEqual([{ id: child, fullName: 'Туршилт Хүүхэд', birthDate: '2018-03-01' }]);
    const view = await ctx.as('parent').get(`/api/me/family/${child}`);
    expect(view.status).toBe(200);
    expect(view.body.appointments).toHaveLength(1);
    expect(view.body.files).toEqual([expect.objectContaining({ id: file.id, originalName: 'xray.png' })]);
    expect(view.body).toHaveProperty('treatment');
    expect(view.body).toHaveProperty('invoices');
    const link = await ctx.as('parent').get(`/api/me/family/${child}/files/${file.id}/link?mode=view`);
    expect(link.status).toBe(200);
    expect(link.body.url).toBeTruthy();
  });

  it('холбоогүй хүүхэд, эмч, өвчтөн өөрөө холбох; давхар, өөрийгөө, урвуу холбоосыг татгалзана', async () => {
    await linkedPatient(ctx, 'parent', b.patient1);
    expect((await ctx.as('parent').get(`/api/me/family/${child}`)).status).toBe(404);
    expect((await ctx.as('parent').get(`/api/me/family/${b.patient2}`)).status).toBe(404);
    expect((await ctx.as('doctor').post(`/api/patients/${b.patient1}/family`).send({ childId: child })).status).toBe(
      403,
    );
    expect((await ctx.as('parent').post(`/api/patients/${b.patient1}/family`).send({ childId: child })).status).toBe(
      403,
    );
    const self = await ctx.as('reception').post(`/api/patients/${b.patient1}/family`).send({ childId: b.patient1 });
    expect(self.status).toBe(400);
    await linkChild();
    const again = await ctx.as('reception').post(`/api/patients/${b.patient1}/family`).send({ childId: child });
    expect(again.status).toBe(409);
    const reverse = await ctx.as('reception').post(`/api/patients/${child}/family`).send({ childId: b.patient1 });
    expect(reverse.status).toBe(409);
  });

  it('холбоосыг шалтгаантай дуусгана; дараа нь эцэг эх харахгүй, түүх үлдэнэ', async () => {
    const id = await linkChild();
    await linkedPatient(ctx, 'parent', b.patient1);
    expect((await ctx.as('parent').get(`/api/me/family/${child}`)).status).toBe(200);
    expect((await ctx.as('reception').post(`/api/family-links/${id}/end`).send({ reason: ' ' })).status).toBe(400);
    expect((await ctx.as('doctor').post(`/api/family-links/${id}/end`).send({ reason: 'Буруу' })).status).toBe(403);
    expect(
      (await ctx.as('reception').post(`/api/family-links/${id}/end`).send({ reason: 'Буруу холбосон' })).status,
    ).toBe(200);
    expect((await ctx.as('parent').get(`/api/me/family/${child}`)).status).toBe(404);
    expect((await ctx.as('parent').get('/api/me/family')).body.children).toEqual([]);
    expect(await audits('family.unlink')).toHaveLength(1);
    expect((await ctx.as('reception').post(`/api/family-links/${id}/end`).send({ reason: 'x' })).status).toBe(409);
  });
});

describe('Үзлэгийн дараах үнэлгээ', () => {
  it('өвчтөн дууссан үзлэгээ нэг удаа үнэлнэ; өндөр үнэлгээнд Google холбоос гарна', async () => {
    await ctx.db.update(settings).set({ googleReviewUrl: 'https://g.page/r/test-clinic/review' });
    const visitId = await finishedVisit(b.patient1);
    await linkedPatient(ctx, 'p1', b.patient1);
    const pending = await ctx.as('p1').get('/api/me/ratings/pending');
    expect(pending.body.visit).toMatchObject({ id: visitId, serviceName: expect.any(String) });

    const res = await ctx
      .as('p1')
      .post(`/api/me/visits/${visitId}/rating`)
      .send({ stars: 5, comment: 'Маш сайн', publish: true });
    expect(res.status).toBe(201);
    expect(res.body.googleReviewUrl).toBe('https://g.page/r/test-clinic/review');
    expect((await ctx.as('p1').get('/api/me/ratings/pending')).body.visit).toBeNull();
    expect(await audits('rating.create')).toHaveLength(1);

    const again = await ctx.as('p1').post(`/api/me/visits/${visitId}/rating`).send({ stars: 4, comment: '' });
    expect(again.status).toBe(409);

    const list = await ctx.as('admin').get('/api/ratings?month=2026-12');
    expect(list.body).toMatchObject({ count: 1, average: 5 });
    expect(list.body.ratings[0]).toMatchObject({ stars: 5, comment: 'Маш сайн', publishConsent: true });
  });

  it('бага үнэлгээнд Google холбоос гарахгүй; бусдын болон дуусаагүй үзлэг, буруу од татгалзана', async () => {
    await ctx.db.update(settings).set({ googleReviewUrl: 'https://g.page/r/test-clinic/review' });
    const visitId = await finishedVisit(b.patient1);
    await linkedPatient(ctx, 'p2', b.patient2);
    expect((await ctx.as('p2').post(`/api/me/visits/${visitId}/rating`).send({ stars: 5 })).status).toBe(404);
    await linkedPatient(ctx, 'p1', b.patient1);
    expect((await ctx.as('p1').post(`/api/me/visits/${visitId}/rating`).send({ stars: 6 })).status).toBe(400);
    expect((await ctx.as('p1').post(`/api/me/visits/${visitId}/rating`).send({ stars: 0 })).status).toBe(400);
    const low = await ctx
      .as('p1')
      .post(`/api/me/visits/${visitId}/rating`)
      .send({ stars: 2, comment: 'Удаан хүлээсэн' });
    expect(low.status).toBe(201);
    expect(low.body.googleReviewUrl).toBeNull();
    expect(low.body.rating.publishConsent).toBe(false);

    // A visit still in progress cannot be rated.
    const appointmentId = await book(ctx, b, localIso('2026-12-14', '12:00'), { patientId: b.patient1 });
    ctx.clock.current = new Date(localIso('2026-12-14', '11:55'));
    await ctx.as('reception').post(`/api/appointments/${appointmentId}/arrive`);
    const open = (await ctx.as('doctor').post('/api/visits').send({ appointmentId })).body.visit.id as string;
    expect((await ctx.as('p1').post(`/api/me/visits/${open}/rating`).send({ stars: 5 })).status).toBe(409);

    expect((await ctx.as('reception').get('/api/ratings?month=2026-12')).status).toBe(403);
  });

  it('Google холбоосыг зөвхөн админ, https хаягаар тохируулна', async () => {
    expect((await ctx.as('admin').patch('/api/settings').send({ googleReviewUrl: 'http://x.example' })).status).toBe(
      400,
    );
    expect(
      (await ctx.as('reception').patch('/api/settings').send({ googleReviewUrl: 'https://x.example' })).status,
    ).toBe(403);
    expect((await ctx.as('admin').patch('/api/settings').send({ googleReviewUrl: 'https://x.example/r' })).status).toBe(
      200,
    );
  });
});
