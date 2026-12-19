import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { appointments, auditLog } from '../../db/schema';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const PDF = Buffer.from('%PDF-1.4\n%fake\n');

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

/** Doctor 1 sees patient 1 at 10:00 on Monday and writes a note; reception finishes (round 2). */
async function finishedVisit(note: string): Promise<string> {
  const appointmentId = await book(ctx, b, localIso('2026-12-14', '10:00'));
  ctx.clock.current = new Date(localIso('2026-12-14', '09:55'));
  await ctx.as('reception').post(`/api/appointments/${appointmentId}/arrive`);
  const visit = (await ctx.as('doctor').post('/api/visits').send({ appointmentId })).body.visit.id as string;
  ctx.clock.current = new Date(localIso('2026-12-14', '10:30'));
  expect((await ctx.as('doctor').patch(`/api/visits/${visit}/note`).send({ note })).status).toBe(200);
  expect((await ctx.as('reception').post(`/api/visits/${visit}/finish`).send({})).status).toBe(200);
  return visit;
}

async function planWithStep(token = 'doctor', tooth = 36) {
  const plan = await ctx
    .as(token)
    .post('/api/treatment-plans')
    .send({ patientId: b.patient1, title: 'Суваг эмчилгээ' });
  expect(plan.status).toBe(201);
  const step = await ctx
    .as(token)
    .post(`/api/treatment-plans/${plan.body.plan.id}/steps`)
    .send({ serviceId: b.filling, tooth, note: 'Суваг цэвэрлэх', price: 120_000 });
  expect(step.status).toBe(201);
  return { planId: plan.body.plan.id as string, stepId: step.body.step.id as string };
}

describe('Дараагийн өвчтөн: сүүлийн тэмдэглэл, дараагийн алхам', () => {
  it('эмч өөрийн өвчтөний сүүлийн үзлэгийн тэмдэглэл, төлөвлөгөөний дараагийн алхмыг харна', async () => {
    await finishedVisit('36-д ломбо тавьсан');
    await planWithStep();
    const res = await ctx.as('doctor').get(`/api/patients/${b.patient1}/summary`);
    expect(res.status).toBe(200);
    expect(res.body.lastVisit).toMatchObject({ note: '36-д ломбо тавьсан', doctorName: 'Туршилт doctor' });
    expect(res.body.nextStep).toMatchObject({
      planTitle: 'Суваг эмчилгээ',
      note: 'Суваг цэвэрлэх',
      tooth: 36,
      price: 120_000,
    });
  });

  it('өөрийн биш өвчтөний товчоог эмч харахгүй; үзлэггүй өвчтөнд хоосон', async () => {
    await book(ctx, b, localIso('2026-12-14', '11:00'), {
      patientId: b.patient2,
      doctorId: b.doctor2,
      roomId: b.room2,
    });
    expect((await ctx.as('doctor').get(`/api/patients/${b.patient2}/summary`)).status).toBe(403);
    const res = await ctx.as('doctor2').get(`/api/patients/${b.patient2}/summary`);
    expect(res.body).toEqual({ lastVisit: null, nextStep: null, nextDoctorNote: null });
  });
});

describe('Дараагийн эмчид тэмдэглэл', () => {
  it('эмч өвчтөний картад дараагийн эмчид тэмдэглэл үлдээж, нөгөө эмч товчоонд харна', async () => {
    await finishedVisit('');
    const put = await ctx
      .as('doctor')
      .put(`/api/patients/${b.patient1}/next-doctor-note`)
      .send({ text: 'Хүүхэд айдаг, зөөлөн харьцаарай' });
    expect(put.status).toBe(200);
    await book(ctx, b, localIso('2026-12-16', '10:00'), { doctorId: b.doctor2, roomId: b.room2 });
    const res = await ctx.as('doctor2').get(`/api/patients/${b.patient1}/summary`);
    expect(res.body.nextDoctorNote).toMatchObject({
      text: 'Хүүхэд айдаг, зөөлөн харьцаарай',
      byName: 'Туршилт doctor',
    });
    const audit = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'patient.next_doctor_note'));
    expect(audit).toHaveLength(1);
  });

  it('ресепшн тэмдэглэл бичихгүй; эмч өөрийн биш өвчтөнд бичихгүй; хэт урт бол татгалзана', async () => {
    await finishedVisit('');
    expect(
      (await ctx.as('reception').put(`/api/patients/${b.patient1}/next-doctor-note`).send({ text: 'x' })).status,
    ).toBe(403);
    expect(
      (await ctx.as('doctor2').put(`/api/patients/${b.patient1}/next-doctor-note`).send({ text: 'x' })).status,
    ).toBe(403);
    expect(
      (
        await ctx
          .as('doctor')
          .put(`/api/patients/${b.patient1}/next-doctor-note`)
          .send({ text: 'x'.repeat(2001) })
      ).status,
    ).toBe(400);
  });
});

describe('Сул цагаа ресепшнд мэдэгдэх', () => {
  it('эмч өөрийн сул цагийг нэг товчоор мэдэгдэж, ресепшн харж, хаана', async () => {
    await book(ctx, b, localIso('2026-12-14', '10:00'));
    const offer = await ctx
      .as('doctor')
      .post('/api/doctor/free-gaps')
      .send({ startsAt: localIso('2026-12-14', '11:00'), endsAt: localIso('2026-12-14', '12:00') });
    expect(offer.status).toBe(201);
    const list = await ctx.as('reception').get('/api/free-gaps');
    expect(list.status).toBe(200);
    expect(list.body.gaps).toEqual([
      expect.objectContaining({
        id: offer.body.gap.id,
        doctorName: 'Туршилт doctor',
        startsAt: localIso('2026-12-14', '11:00'),
      }),
    ]);
    expect((await ctx.as('reception').post(`/api/free-gaps/${offer.body.gap.id}/dismiss`)).status).toBe(200);
    expect((await ctx.as('reception').get('/api/free-gaps')).body.gaps).toHaveLength(0);
  });

  it('захиалгатай, өнгөрсөн, ажлын цагаас гадуурх цагийг сул гэж мэдэгдэхгүй', async () => {
    await book(ctx, b, localIso('2026-12-14', '10:00'));
    const send = (from: string, to: string) =>
      ctx
        .as('doctor')
        .post('/api/doctor/free-gaps')
        .send({ startsAt: localIso('2026-12-14', from), endsAt: localIso('2026-12-14', to) });
    expect((await send('09:45', '10:15')).status).toBe(409);
    expect((await send('07:00', '07:30')).status).toBe(409);
    ctx.clock.current = new Date(localIso('2026-12-14', '13:00'));
    expect((await send('12:00', '12:30')).status).toBe(409);
    expect((await send('14:00', '13:30')).status).toBe(400);
  });

  it('ресепшн, админ мэдэгдэл үүсгэхгүй; эмч жагсаалт харахгүй', async () => {
    const body = { startsAt: localIso('2026-12-14', '11:00'), endsAt: localIso('2026-12-14', '12:00') };
    expect((await ctx.as('reception').post('/api/doctor/free-gaps').send(body)).status).toBe(403);
    expect((await ctx.as('doctor').get('/api/free-gaps')).status).toBe(403);
  });
});

describe('Өвчтөнийг өөр эмч рүү шилжүүлэх хүсэлт', () => {
  let appt: string;
  beforeEach(async () => {
    appt = await book(ctx, b, localIso('2026-12-15', '10:00'));
  });
  const ask = (token = 'doctor', body: object = {}) =>
    ctx
      .as(token)
      .post('/api/transfer-requests')
      .send({ appointmentId: appt, toDoctorId: b.doctor2, reason: 'Мэс засал шаардлагатай', ...body });

  it('эмч хүсэлт гаргаж, ресепшн батлахад цаг нөгөө эмч рүү шилжиж, өвчтөнд мэдэгдэх дуудлага үүснэ', async () => {
    const req = await ask();
    expect(req.status).toBe(201);
    expect((await ctx.as('reception').get('/api/transfer-requests')).body.requests).toHaveLength(1);
    const ok = await ctx.as('reception').post(`/api/transfer-requests/${req.body.request.id}/approve`);
    expect(ok.status).toBe(200);
    const [row] = await ctx.db.select().from(appointments).where(eq(appointments.id, appt));
    expect(row.doctorId).toBe(b.doctor2);
    expect(row.informNeeded).toBe(true);
    expect((await ctx.as('reception').get('/api/transfer-requests')).body.requests).toHaveLength(0);
  });

  it('нөгөө эмч тэр цагт завгүй бол батлахгүй; татгалзвал цаг хэвээр', async () => {
    const req = await ask();
    await book(ctx, b, localIso('2026-12-15', '10:00'), {
      patientId: b.patient2,
      doctorId: b.doctor2,
      roomId: b.room2,
    });
    const busy = await ctx.as('admin').post(`/api/transfer-requests/${req.body.request.id}/approve`);
    expect(busy.status).toBe(409);
    expect(busy.body.code).toBe('doctor_busy');
    const no = await ctx
      .as('admin')
      .post(`/api/transfer-requests/${req.body.request.id}/reject`)
      .send({ note: 'Эмч завгүй' });
    expect(no.status).toBe(200);
    const [row] = await ctx.db.select().from(appointments).where(eq(appointments.id, appt));
    expect(row.doctorId).toBe(b.doctor);
  });

  it('өөр эмчийн цаг, өөрөө рүүгээ, давхар хүсэлт, ресепшний хүсэлт, эмчийн батлахыг татгалзана', async () => {
    expect((await ask('doctor2', { toDoctorId: b.doctor })).status).toBe(403);
    expect((await ask('doctor', { toDoctorId: b.doctor })).status).toBe(400);
    expect((await ask('reception')).status).toBe(403);
    const first = await ask();
    expect((await ask()).status).toBe(409);
    expect((await ctx.as('doctor2').post(`/api/transfer-requests/${first.body.request.id}/approve`)).status).toBe(403);
  });
});

describe('Шүдний диаграмд эмчилсэн, эмчлэх шүд', () => {
  it('шүдний жагсаалт төлөвлөгөөнд байгаа эмчлэх шүдийг тусад нь өгнө', async () => {
    await finishedVisit('');
    await ctx.as('doctor').post(`/api/patients/${b.patient1}/teeth`).send({ tooth: 11, condition: 'Ломбо' });
    await planWithStep('doctor', 36);
    const res = await ctx.as('doctor').get(`/api/patients/${b.patient1}/teeth`);
    expect(res.status).toBe(200);
    expect(res.body.teeth.map((t: { tooth: number }) => t.tooth)).toEqual([11]);
    expect(res.body.planned).toEqual([36]);
  });
});

describe('Эмчилгээний төлөвлөгөөний PDF', () => {
  it('эмч үе шат бүрийн ойролцоо үнэтэй PDF татаж, аудитад бичигдэнэ', async () => {
    await finishedVisit('');
    const { planId } = await planWithStep();
    const res = await ctx.as('doctor').get(`/api/treatment-plans/${planId}/pdf`).buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(Buffer.from(res.body).subarray(0, 5).toString()).toBe('%PDF-');
    const audit = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'plan.pdf_download'));
    expect(audit).toHaveLength(1);
  });

  it('өөрийн биш өвчтөний төлөвлөгөөний PDF-г эмч татахгүй', async () => {
    await finishedVisit('');
    const { planId } = await planWithStep();
    expect((await ctx.as('doctor2').get(`/api/treatment-plans/${planId}/pdf`)).status).toBe(403);
  });
});

describe('Өмнө, дараах зураг', () => {
  const upload = (data: Buffer, name: string) =>
    ctx.as('doctor').post(`/api/patients/${b.patient1}/files`).attach('file', data, name);

  it('эмч зургийг "өмнө", "дараа" гэж тэмдэглэж, жагсаалтад харагдана', async () => {
    await finishedVisit('');
    const before = (await upload(PNG, 'before.png')).body.file.id as string;
    const res = await ctx.as('doctor').patch(`/api/files/${before}/kind`).send({ kind: 'before' });
    expect(res.status).toBe(200);
    const list = await ctx.as('doctor').get(`/api/patients/${b.patient1}/files`);
    expect(list.body.files[0].photoKind).toBe('before');
    expect(
      (await ctx.as('doctor').patch(`/api/files/${before}/kind`).send({ kind: null })).body.file.photoKind,
    ).toBeNull();
  });

  it('PDF-г зураг гэж тэмдэглэхгүй; ресепшн тэмдэглэхгүй; буруу утга татгалзана', async () => {
    await finishedVisit('');
    const pdf = (await upload(PDF, 'doc.pdf')).body.file.id as string;
    const png = (await upload(PNG, 'a.png')).body.file.id as string;
    expect((await ctx.as('doctor').patch(`/api/files/${pdf}/kind`).send({ kind: 'after' })).status).toBe(400);
    expect((await ctx.as('reception').patch(`/api/files/${png}/kind`).send({ kind: 'after' })).status).toBe(403);
    expect((await ctx.as('doctor').patch(`/api/files/${png}/kind`).send({ kind: 'middle' })).status).toBe(400);
  });
});

describe('Эмчийн мэргэшил, туршлага вэб сайтад', () => {
  it('эмч мэргэшил, туршлагаа бөглөхөд вэбийн эмчийн картын мэдээлэлд автоматаар гарна', async () => {
    const res = await ctx
      .as('doctor')
      .patch('/api/me/profile')
      .send({ qualifications: 'Гажиг заслын их эмч', experienceYears: 12 });
    expect(res.status).toBe(200);
    const options = await ctx.api.get('/api/public/booking-options');
    const doc = options.body.doctors.find((d: { id: string }) => d.id === b.doctor);
    expect(doc).toMatchObject({ qualifications: 'Гажиг заслын их эмч', experienceYears: 12 });
    const other = options.body.doctors.find((d: { id: string }) => d.id === b.doctor2);
    expect(other).toMatchObject({ qualifications: '', experienceYears: null });
  });

  it('хэт урт мэргэшил, сөрөг эсвэл 70-аас их туршлагыг татгалзана', async () => {
    expect(
      (
        await ctx
          .as('doctor')
          .patch('/api/me/profile')
          .send({ qualifications: 'x'.repeat(301) })
      ).status,
    ).toBe(400);
    expect((await ctx.as('doctor').patch('/api/me/profile').send({ experienceYears: -1 })).status).toBe(400);
    expect((await ctx.as('doctor').patch('/api/me/profile').send({ experienceYears: 71 })).status).toBe(400);
  });
});
