import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { appointments, auditLog, rooms, staff, visits } from '../../db/schema';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;
beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

function create(startsAt: string, extra: Record<string, string> = {}) {
  return ctx
    .as('reception')
    .post('/api/appointments')
    .send({ patientId: b.patient1, doctorId: b.doctor, roomId: b.room1, serviceId: b.filling, startsAt, ...extra });
}

describe('Унтраасан үйлчилгээ, өрөөг захиалахгүй', () => {
  it('унтраасан үйлчилгээг ресепшн болон онлайнаар захиалж чадахгүй', async () => {
    await ctx.as('admin').patch(`/api/services/${b.filling}`).send({ active: false });
    const staffRes = await create(localIso('2026-12-15', '10:00'));
    expect(staffRes.status).toBe(400);
    expect(staffRes.body.code).toBe('invalid_service');
    const online = await ctx.api.post('/api/public/bookings').send({
      branchId: b.branchId,
      serviceId: b.filling,
      startsAt: localIso('2026-12-15', '10:00'),
      fullName: 'Онлайн Туршилт',
      phone: '88001100',
    });
    expect(online.status).toBe(400);
    const options = await ctx.api.get('/api/public/booking-options');
    expect(options.body.services.map((s: { id: string }) => s.id)).not.toContain(b.filling);
  });

  it('унтраасан өрөөг захиалж чадахгүй; асаалттай өрөө болно', async () => {
    await ctx.as('admin').patch(`/api/rooms/${b.room1}`).send({ active: false });
    const res = await create(localIso('2026-12-15', '10:00'));
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('invalid_room');
    expect((await create(localIso('2026-12-15', '10:00'), { roomId: b.room2 })).status).toBe(201);
  });

  it('унтраасан өрөөг автоматаар сонгохгүй', async () => {
    await ctx.as('admin').patch(`/api/rooms/${b.room1}`).send({ active: false });
    await ctx.as('admin').patch(`/api/rooms/${b.room2}`).send({ active: false });
    const online = await ctx.api.post('/api/public/bookings').send({
      branchId: b.branchId,
      serviceId: b.filling,
      startsAt: localIso('2026-12-15', '10:00'),
      fullName: 'Онлайн Туршилт',
      phone: '88001100',
    });
    // The public page reports every "no longer free" refusal as slot_taken (booking.service on main).
    expect(online.status).toBe(409);
    expect(online.body.code).toBe('slot_taken');
  });
});

describe('Эмчийн долоо хоногийн хуваарь', () => {
  beforeEach(async () => {
    await ctx
      .as('admin')
      .put(`/api/team/doctors/${b.doctor}/hours`)
      .send({ workHours: { mon: ['09:00', '13:00'], tue: ['09:00', '13:00'] } });
  });

  it('ажлын цагт захиална', async () => {
    expect((await create(localIso('2026-12-15', '10:00'))).status).toBe(201);
  });

  it('ажлын цагаас гадуур эсвэл ажлын бус өдөр татгалзана', async () => {
    expect((await create(localIso('2026-12-15', '14:00'))).body.code).toBe('outside_doctor_hours');
    expect((await create(localIso('2026-12-16', '10:00'))).body.code).toBe('doctor_day_off');
  });
});

describe('Сул цагийн жагсаалт (захиалгын шидтэн)', () => {
  const slots = async (date: string, extra: Record<string, string> = {}) => {
    const q = new URLSearchParams({ date, doctorId: b.doctor, serviceId: b.filling, patientId: b.patient1, ...extra });
    const res = await ctx.as('reception').get(`/api/appointments/availability?${q}`);
    expect(res.status).toBe(200);
    return res.body.slots as { time: string; ok: boolean; reason: string | null }[];
  };
  type Slot = { time: string; ok: boolean; reason: string | null };
  const at = (list: Slot[], time: string) => list.find((s) => s.time === time);

  it('сул цагийг зөвшөөрч, өнгөрсөн цагийг "past" гэж хаана', async () => {
    ctx.clock.current = new Date(localIso('2026-12-15', '10:05'));
    const list = await slots('2026-12-15');
    expect(at(list, '09:00')).toMatchObject({ ok: false, reason: 'past' });
    expect(at(list, '11:00')).toMatchObject({ ok: true, reason: null });
  });

  it('ажлын цагт багтахгүйг "no_fit" гэнэ', async () => {
    const list = await slots('2026-12-15');
    expect(at(list, '17:45')).toMatchObject({ ok: false, reason: 'no_fit' });
    expect(at(list, '17:30')).toMatchObject({ ok: true });
  });

  it('эмч завгүй, өвчтөн давхцал, өрөөгүй шалтгааныг ялгана', async () => {
    await book(ctx, b, localIso('2026-12-15', '10:00'), { patientId: b.patient2 }); // doctor busy, room1
    await book(ctx, b, localIso('2026-12-15', '11:00'), { doctorId: b.doctor2, roomId: b.room1 }); // patient1 busy
    await book(ctx, b, localIso('2026-12-15', '12:00'), {
      doctorId: b.doctor2,
      patientId: b.patient2,
      roomId: b.room1,
    });
    const p3 = await ctx.as('reception').post('/api/patients').send({ fullName: 'Гурав', phone: '99110033' });
    const [doctor3] = await ctx.db
      .insert(staff)
      .values({ email: 'doctor3@example.com', role: 'doctor', branchId: b.branchId, fullName: 'Гурав эмч' })
      .returning();
    await book(ctx, b, localIso('2026-12-15', '12:00'), {
      doctorId: doctor3.id,
      patientId: p3.body.patient.id,
      roomId: b.room2,
    });
    const list = await slots('2026-12-15');
    expect(at(list, '10:00')).toMatchObject({ ok: false, reason: 'doctor_busy' });
    expect(at(list, '11:00')).toMatchObject({ ok: false, reason: 'overlap' });
    expect(at(list, '12:00')?.reason).toBe('no_room');
  });

  it('эмчийн амралтын өдөр бүх цаг "day_off"', async () => {
    await ctx.as('admin').put(`/api/team/doctors/${b.doctor}/schedule/2026-12-15`).send({ isDayOff: true });
    const list = await slots('2026-12-15');
    expect(list.every((s) => !s.ok && s.reason === 'day_off')).toBe(true);
  });

  it('ням гарагт хаалттай гэж хариулна', async () => {
    const res = await ctx
      .as('reception')
      .get(`/api/appointments/availability?date=2026-12-20&doctorId=${b.doctor}&serviceId=${b.filling}`);
    expect(res.body).toMatchObject({ closed: true, slots: [] });
  });

  it('эмч сул цаг шалгах эрхгүй', async () => {
    const res = await ctx
      .as('doctor')
      .get(`/api/appointments/availability?date=2026-12-15&doctorId=${b.doctor}&serviceId=${b.filling}`);
    expect(res.status).toBe(403);
  });
});

describe('Өнөөдрийн жагсаалт ба өрөөнд оруулах', () => {
  it('жагсаалт өвчтөн, үйлчилгээ, эмч, өрөө, үнэ, харшлыг агуулна', async () => {
    await ctx.as('reception').patch(`/api/patients/${b.patient1}`).send({ allergy: 'Пенициллин' });
    await book(ctx, b, localIso('2026-12-15', '10:00'));
    const res = await ctx.as('reception').get('/api/appointments?date=2026-12-15');
    expect(res.body.appointments[0]).toMatchObject({
      patientName: 'Туршилт Бат',
      serviceName: 'Ломбо',
      price: 50_000,
      roomName: '101',
      allergy: 'Пенициллин',
      doctorName: 'Туршилт doctor',
    });
  });

  it('ирсэн өвчтөнийг ресепшн өрөөнд оруулна (үзлэг эхэлнэ)', async () => {
    ctx.clock.current = new Date(localIso('2026-12-15', '09:55'));
    const id = await book(ctx, b, localIso('2026-12-15', '10:00'));
    await ctx.as('reception').post(`/api/appointments/${id}/arrive`);
    const res = await ctx.as('reception').post(`/api/appointments/${id}/seat`).send({});
    expect(res.status).toBe(201);
    const [appt] = await ctx.db.select().from(appointments).where(eq(appointments.id, id));
    expect(appt.status).toBe('in_treatment');
    expect(await ctx.db.select().from(visits)).toHaveLength(1);
    const actions = (await ctx.db.select().from(auditLog)).map((a) => a.action);
    expect(actions).toContain('visit.start');
  });

  it('өрөө цэвэрлэгдэж байвал татгалзаж, сул өрөө санал болгоно', async () => {
    ctx.clock.current = new Date(localIso('2026-12-15', '09:55'));
    const id = await book(ctx, b, localIso('2026-12-15', '10:00'));
    await ctx.as('reception').post(`/api/appointments/${id}/arrive`);
    await ctx.db.update(rooms).set({ status: 'cleaning' }).where(eq(rooms.id, b.room1));
    const res = await ctx.as('reception').post(`/api/appointments/${id}/seat`).send({});
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('room_cleaning');
    expect(res.body.message).toContain('цэвэрлэ');
    const free = await ctx.as('reception').get(`/api/appointments/${id}/free-rooms`);
    expect(free.body.rooms.map((r: { id: string }) => r.id)).toEqual([b.room2]);
    const moved = await ctx.as('reception').post(`/api/appointments/${id}/seat`).send({ roomId: b.room2 });
    expect(moved.status).toBe(201);
    const [appt] = await ctx.db.select().from(appointments).where(eq(appointments.id, id));
    expect(appt.roomId).toBe(b.room2);
  });

  it('өрөөнд өөр өвчтөн эмчилгээнд байвал татгалзана', async () => {
    ctx.clock.current = new Date(localIso('2026-12-15', '09:00'));
    const first = await book(ctx, b, localIso('2026-12-15', '09:30'), { serviceId: b.consult });
    const second = await book(ctx, b, localIso('2026-12-15', '10:00'), { doctorId: b.doctor2, patientId: b.patient2 });
    await ctx.as('reception').post(`/api/appointments/${first}/arrive`);
    await ctx.as('reception').post(`/api/appointments/${first}/seat`).send({});
    await ctx.as('reception').post(`/api/appointments/${second}/arrive`);
    const res = await ctx.as('reception').post(`/api/appointments/${second}/seat`).send({});
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('room_busy_now');
  });

  it('ирээгүй өвчтөнийг өрөөнд оруулахгүй; эмч бусдын өвчтөнийг оруулахгүй', async () => {
    const id = await book(ctx, b, localIso('2026-12-15', '10:00'));
    expect((await ctx.as('reception').post(`/api/appointments/${id}/seat`).send({})).body.code).toBe('not_arrived');
    await ctx.as('reception').post(`/api/appointments/${id}/arrive`);
    expect((await ctx.as('doctor2').post(`/api/appointments/${id}/seat`).send({})).status).toBe(403);
  });
});

describe('Шидтэнгээс захиалах', () => {
  it('өрөө сонгоогүй бол эмчийн салбарын сул өрөөг сонгоно', async () => {
    await book(ctx, b, localIso('2026-12-15', '10:00'), { doctorId: b.doctor2, patientId: b.patient2 });
    const res = await ctx
      .as('reception')
      .post('/api/appointments')
      .send({
        patientId: b.patient1,
        doctorId: b.doctor,
        serviceId: b.filling,
        startsAt: localIso('2026-12-15', '10:00'),
      });
    expect(res.status).toBe(201);
    expect(res.body.appointment.roomId).toBe(b.room2);
  });

  it('сул өрөө байхгүй бол "Өрөөгүй" гэж татгалзана', async () => {
    await ctx.as('admin').patch(`/api/rooms/${b.room2}`).send({ active: false });
    await book(ctx, b, localIso('2026-12-15', '10:00'), { doctorId: b.doctor2, patientId: b.patient2 });
    const res = await ctx
      .as('reception')
      .post('/api/appointments')
      .send({
        patientId: b.patient1,
        doctorId: b.doctor,
        serviceId: b.filling,
        startsAt: localIso('2026-12-15', '10:00'),
      });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('no_free_room');
  });

  it('онлайн захиалга өдрийн хуваарьт шууд гарна; эмч зөвхөн өөрийнхийг', async () => {
    await ctx.api.post('/api/public/bookings').send({
      branchId: b.branchId,
      serviceId: b.filling,
      doctorId: b.doctor2,
      startsAt: localIso('2026-12-16', '10:00'),
      fullName: 'Онлайн Туршилт',
      phone: '88001100',
    });
    const day = { date: '2026-12-16' };
    const res = await ctx.as('reception').get('/api/appointments').query(day);
    expect(res.body.appointments).toHaveLength(1);
    expect(res.body.appointments[0]).toMatchObject({ status: 'confirmed', patientName: 'Онлайн Туршилт' });
    expect((await ctx.as('doctor').get('/api/appointments').query(day)).body.appointments).toHaveLength(0);
  });
});
