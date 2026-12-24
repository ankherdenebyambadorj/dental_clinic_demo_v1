import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { appointments } from '../../db/schema';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

/** Round 5: the bell. Each staff member gets what is waiting for them, and only that. */
const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

type Item = {
  key: string;
  kind: string;
  title: string;
  text: string;
  at: string;
  go: { section: string; tab?: string };
};
const bell = async (role: 'admin' | 'reception' | 'doctor' | 'doctor2'): Promise<Item[]> => {
  const res = await ctx.as(role).get('/api/notifications');
  expect(res.status).toBe(200);
  return res.body.items as Item[];
};
const kinds = (items: Item[]) => items.map((i) => i.kind);

describe('Хонх: чөлөөний хүсэлт', () => {
  it('ресепшний чөлөөний хүсэлт админы хонхонд шууд ирж, хариу нь ресепшнд очно', async () => {
    const sent = await ctx
      .as('reception')
      .post('/api/staff-requests')
      .send({ kind: 'leave', workDate: '2026-12-16', reason: 'Гэр бүлийн ажил' });
    expect(sent.status).toBe(201);
    const forAdmin = await bell('admin');
    const item = forAdmin.find((i) => i.kind === 'request');
    expect(item).toMatchObject({ go: { section: 'profile', tab: 'requests' } });
    expect(item?.text).toContain('Туршилт reception');
    // Nobody else decides requests, so nobody else is told.
    expect(kinds(await bell('doctor'))).not.toContain('request');

    const decided = await ctx
      .as('admin')
      .post(`/api/staff-requests/${sent.body.request.id}/decide`)
      .send({ approve: false, note: 'Тэр өдөр ачаалал ихтэй' });
    expect(decided.status).toBe(200);
    expect(kinds(await bell('admin'))).not.toContain('request');
    const answer = (await bell('reception')).find((i) => i.kind === 'request_answer');
    expect(answer).toMatchObject({
      title: 'Чөлөөний хүсэлт татгалзагдлаа',
      go: { section: 'profile', tab: 'schedule' },
    });
    expect(kinds(await bell('doctor'))).not.toContain('request_answer');
  });
});

describe('Хонх: мэдэгдэл ба тэмдэглэл', () => {
  it('админы мэдэгдэл бусад бүх ажилтны хонхонд гарч, уншсаны дараа арилна', async () => {
    const res = await ctx.as('admin').post('/api/announcements').send({ title: 'Хурал', body: 'Баасан 17:00' });
    expect(res.status).toBe(201);
    expect((await bell('reception')).filter((i) => i.kind === 'announcement').map((i) => i.title)).toEqual(['Хурал']);
    expect(kinds(await bell('doctor'))).toContain('announcement');
    // The author is not told about their own post.
    expect(kinds(await bell('admin'))).not.toContain('announcement');
    await ctx.as('reception').post(`/api/announcements/${res.body.announcement.id}/read`).send({});
    expect(kinds(await bell('reception'))).not.toContain('announcement');
    expect(kinds(await bell('doctor'))).toContain('announcement');
  });

  it('хаягласан тэмдэглэл зөвхөн хүлээн авагчийн хонхонд гарна', async () => {
    const apptId = await book(ctx, b, localIso('2026-12-14', '10:00'));
    const note = await ctx
      .as('doctor')
      .post(`/api/patients/${b.patient1}/notes`)
      .send({ toStaffId: b.reception, body: 'Дараагийн цаг өгөөрэй', appointmentId: apptId });
    expect(note.status).toBe(201);
    const item = (await bell('reception')).find((i) => i.kind === 'note');
    expect(item).toMatchObject({ go: { section: 'home' } });
    expect(item?.text).toContain('Туршилт doctor');
    expect(kinds(await bell('admin'))).not.toContain('note');
    await ctx.as('reception').post(`/api/notes/${note.body.note.id}/read`).send({});
    expect(kinds(await bell('reception'))).not.toContain('note');
  });
});

describe('Хонх: цаг ба дуудлага', () => {
  it('онлайн захиалга ресепшн, админ болон тухайн эмчид ирнэ, өөр эмчид ирэхгүй', async () => {
    const res = await ctx.api
      .post('/api/public/bookings')
      .set('X-Forwarded-For', '10.9.0.7')
      .send({
        branchId: b.branchId,
        serviceId: b.filling,
        fullName: 'Онлайн Хонх',
        phone: '88002277',
        doctorId: b.doctor,
        startsAt: localIso('2026-12-15', '11:00'),
      });
    expect(res.status).toBe(201);
    expect(kinds(await bell('reception'))).toContain('booking');
    const forDoctor = (await bell('doctor')).find((i) => i.kind === 'booking');
    expect(forDoctor).toMatchObject({ go: { section: 'booking' } });
    expect(kinds(await bell('admin'))).toContain('booking');
    expect(kinds(await bell('doctor2'))).not.toContain('booking');
  });

  it('ресепшн эмчийн чөлөөгөөр шилжсэн цагийн "мэдэгдэх дуудлага"-г хонхондоо харна', async () => {
    const id = await book(ctx, b, localIso('2026-12-14', '12:00'));
    // A staff-side change (for example the doctor's approved leave) marks the patient to be told.
    await ctx.db.update(appointments).set({ informNeeded: true }).where(eq(appointments.id, id));
    const calls = await ctx.as('reception').get('/api/reminders');
    const due = calls.body.calls.length + calls.body.inform.length;
    const items = (await bell('reception')).filter((i) => i.kind === 'call');
    expect(due).toBeGreaterThan(0);
    expect(items).toHaveLength(due);
    expect(items.map((i) => i.title)).toContain('Мэдэгдэх дуудлага');
    expect(kinds(await bell('doctor'))).not.toContain('call');
  });

  it('нэвтрээгүй хүсэлтэд хариу өгөхгүй', async () => {
    expect((await ctx.api.get('/api/notifications')).status).toBe(401);
  });
});
