import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, settings } from '../../db/schema';
import { seedBasics, type Basics } from '../fixtures';
import { createTestContext, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());

let b: Basics;
beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(ctx.clock.current.getTime() + 3_600_000); // skip the public clinic cache
  b = await seedBasics(ctx);
});

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

const validClinic = {
  name: 'Шинэ Инээмсэглэл',
  phone: '77112233',
  address: 'Туршилтын хаяг 5',
  siteUrl: 'https://clinic.example.mn',
};

describe('Эмнэлгийн мэдээлэл (админ)', () => {
  it('админ хадгална, нийтийн мэдээлэл шууд шинэчлэгдэж, аудит бичигдэнэ', async () => {
    const before = await ctx.api.get('/api/public/clinic');
    expect(before.body.name).toBe('Туршилтын эмнэлэг');
    const res = await ctx.as('admin').put('/api/admin/clinic').send(validClinic);
    expect(res.status).toBe(200);
    expect(res.body.clinic).toMatchObject({ name: validClinic.name, phone: validClinic.phone });
    const after = await ctx.api.get('/api/public/clinic');
    expect(after.body).toMatchObject({ name: validClinic.name, siteUrl: validClinic.siteUrl });
    const audits = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'clinic.update'));
    expect(audits).toHaveLength(1);
  });

  it('ресепшн болон эмч эмнэлгийн тохиргоог өөрчилж чадахгүй', async () => {
    for (const token of ['reception', 'doctor']) {
      const res = await ctx.as(token).put('/api/admin/clinic').send(validClinic);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('no_permission');
      const logo = await ctx.as(token).post('/api/admin/clinic/logo').attach('file', PNG, 'logo.png');
      expect(logo.status).toBe(403);
      const branch = await ctx.as(token).post('/api/branches').send({ name: 'Х', openingHours: {} });
      expect(branch.status).toBe(403);
      const room = await ctx.as(token).post('/api/rooms').send({ branchId: b.branchId, name: '103' });
      expect(room.status).toBe(403);
      const service = await ctx.as(token).post('/api/services').send({ name: 'Х', minutes: 30, price: 1000 });
      expect(service.status).toBe(403);
      const material = await ctx.as(token).post('/api/materials').send({ name: 'Х', unit: 'ш', minQty: 1 });
      expect(material.status).toBe(403);
      const hours = await ctx
        .as(token)
        .put(`/api/team/doctors/${b.doctor}/hours`)
        .send({ workHours: { mon: ['09:00', '13:00'] } });
      expect(hours.status).toBe(403);
    }
  });

  it.each([
    [{ phone: '7711223' }, 'Утасны дугаар 8 оронтой'],
    [{ phone: '77-11-2233' }, 'Утасны дугаар 8 оронтой'],
    [{ siteUrl: 'http://clinic.mn' }, 'https://'],
    [{ siteUrl: 'clinic.mn' }, 'https://'],
    [{ name: 'А' }, '2-60'],
    [{ name: 'А'.repeat(61) }, '2-60'],
  ])('буруу утга татгалзана: %o', async (patch, text) => {
    const res = await ctx
      .as('admin')
      .put('/api/admin/clinic')
      .send({ ...validClinic, ...patch });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain(text);
  });

  it('хаяг, вэб сайт хоосон байж болно', async () => {
    const res = await ctx
      .as('admin')
      .put('/api/admin/clinic')
      .send({ ...validClinic, address: '', siteUrl: '' });
    expect(res.status).toBe(200);
  });
});

describe('Лого', () => {
  it.each([
    ['logo.png', PNG],
    ['logo.jpg', JPG],
    ['logo.webp', WEBP],
  ])('%s зөвшөөрнө, нийтийн мэдээлэлд харагдана', async (name, data) => {
    const res = await ctx.as('admin').post('/api/admin/clinic/logo').attach('file', data, name);
    expect(res.status).toBe(200);
    expect(res.body.clinic.logoUrl).toMatch(/^\/fake-storage\/branding\/logo\//);
    expect((await ctx.api.get('/api/public/clinic')).body.logoUrl).toBe(res.body.clinic.logoUrl);
  });

  it('SVG-г (нэрийг нь .png болгосон ч) татгалзана', async () => {
    for (const name of ['logo.svg', 'logo.png']) {
      const res = await ctx.as('admin').post('/api/admin/clinic/logo').attach('file', SVG, name);
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('PNG, JPG эсвэл WebP');
    }
  });

  it('1MB-аас том логог татгалзана', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]);
    const res = await ctx.as('admin').post('/api/admin/clinic/logo').attach('file', big, 'logo.png');
    expect(res.status).toBe(413);
    expect(res.body.message).toContain('1MB');
  });

  it('"Лого устгах" шүдний тэмдэг рүү буцаана, аудит бичнэ', async () => {
    await ctx.as('admin').post('/api/admin/clinic/logo').attach('file', PNG, 'logo.png');
    const res = await ctx.as('admin').post('/api/admin/clinic/logo/remove');
    expect(res.status).toBe(200);
    expect(res.body.clinic.logoUrl).toBeNull();
    const [row] = await ctx.db.select().from(settings);
    expect(row.clinicLogo).toBe('');
    const actions = (await ctx.db.select().from(auditLog)).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['clinic.logo_set', 'clinic.logo_remove']));
  });
});

describe('GET /api/public/clinic', () => {
  it('зөвхөн нийтийн талбар, ажилтан болон өвчтөний мэдээлэлгүй', async () => {
    const res = await ctx.api.get('/api/public/clinic');
    const text = JSON.stringify(res.body);
    expect(Object.keys(res.body).sort()).toEqual(['address', 'branches', 'logoUrl', 'name', 'phone', 'siteUrl']);
    for (const secret of ['@example.com', 'Туршилт Бат', '99110011', 'ДОТООД', 'Туршилт doctor']) {
      expect(text).not.toContain(secret);
    }
  });

  it('салбарын утас хоосон бол эмнэлгийн утсыг өгнө', async () => {
    await ctx.as('admin').patch(`/api/branches/${b.branchId}`).send({ phone: null });
    const res = await ctx.api.get('/api/public/clinic');
    expect(res.body.branches[0].phone).toBe('77001122');
  });
});

describe('Салбар, өрөө', () => {
  it('админ салбар нэмж, засна; аудит бичнэ', async () => {
    const created = await ctx
      .as('admin')
      .post('/api/branches')
      .send({
        name: 'Баруун салбар',
        address: 'Х гудамж',
        phone: '77009988',
        openingHours: { mon: ['09:00', '17:00'] },
      });
    expect(created.status).toBe(201);
    const edited = await ctx
      .as('admin')
      .patch(`/api/branches/${created.body.branch.id}`)
      .send({ name: 'Баруун салбар 2', phone: null });
    expect(edited.body.branch).toMatchObject({ name: 'Баруун салбар 2', phone: null });
    const actions = (await ctx.db.select().from(auditLog)).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['branch.create', 'branch.update']));
  });

  it('салбарын утас 8 оронтой биш бол татгалзана', async () => {
    const res = await ctx.as('admin').post('/api/branches').send({ name: 'Х', phone: '123', openingHours: {} });
    expect(res.status).toBe(400);
  });

  it('буруу ажлын цагийг татгалзана', async () => {
    const res = await ctx
      .as('admin')
      .patch(`/api/branches/${b.branchId}`)
      .send({ openingHours: { mon: ['18:00', '09:00'] } });
    expect(res.status).toBe(400);
  });

  it('өрөө нэмж, нэрийг сольж, унтраана (устгахгүй)', async () => {
    const created = await ctx.as('admin').post('/api/rooms').send({ branchId: b.branchId, name: '103' });
    expect(created.status).toBe(201);
    const id = created.body.room.id as string;
    const renamed = await ctx.as('admin').patch(`/api/rooms/${id}`).send({ name: 'Рентген' });
    expect(renamed.body.room.name).toBe('Рентген');
    const off = await ctx.as('admin').patch(`/api/rooms/${id}`).send({ active: false });
    expect(off.body.room.active).toBe(false);
    const list = await ctx.as('reception').get('/api/rooms');
    expect(list.body.rooms.find((r: { id: string }) => r.id === id)).toMatchObject({ active: false });
  });
});

describe('Үйлчилгээ, бараа материал', () => {
  it('админ үйлчилгээ нэмж, материалыг нь тохируулна', async () => {
    const res = await ctx
      .as('admin')
      .post('/api/services')
      .send({ name: 'Цайруулалт', minutes: 60, price: 200_000, materials: [{ materialId: b.gloves, qty: 2 }] });
    expect(res.status).toBe(201);
    const list = await ctx.as('admin').get('/api/services');
    const s = list.body.services.find((x: { id: string }) => x.id === res.body.service.id);
    expect(s.materials).toEqual([{ materialId: b.gloves, qty: 2 }]);
  });

  it('үйлчилгээний үнэ сөрөг эсвэл бутархай бол татгалзана', async () => {
    for (const price of [-1, 10.5]) {
      const res = await ctx.as('admin').post('/api/services').send({ name: 'Х', minutes: 30, price });
      expect(res.status).toBe(400);
    }
  });

  it('материал нэмж, нэгж ба доод хэмжээг засна', async () => {
    const res = await ctx.as('admin').post('/api/materials').send({ name: 'Хөвөн', unit: 'ширхэг', minQty: 20 });
    expect(res.status).toBe(201);
    const edited = await ctx.as('admin').patch(`/api/materials/${res.body.material.id}`).send({ unit: 'боодол' });
    expect(edited.body.material.unit).toBe('боодол');
  });

  it('"+10" орлого бичиж, үлдэгдлийг нэмэгдүүлж, аудит бичнэ', async () => {
    const res = await ctx.as('admin').post(`/api/materials/${b.composite}/receipts`).send({ qty: 10 });
    expect(res.status).toBe(201);
    expect(res.body.material.qty).toBe(11);
    expect(res.body.material.lowStock).toBe(false);
    const actions = (await ctx.db.select().from(auditLog)).map((a) => a.action);
    expect(actions).toContain('stock.receipt');
  });

  it('орлого 0 эсвэл сөрөг бол татгалзана; ресепшн орлого бичиж чадахгүй', async () => {
    expect((await ctx.as('admin').post(`/api/materials/${b.composite}/receipts`).send({ qty: 0 })).status).toBe(400);
    expect((await ctx.as('admin').post(`/api/materials/${b.composite}/receipts`).send({ qty: -5 })).status).toBe(400);
    expect((await ctx.as('reception').post(`/api/materials/${b.composite}/receipts`).send({ qty: 10 })).status).toBe(
      403,
    );
  });
});

describe('Эмчийн хуваарь', () => {
  it('админ ажлын өдөр, цагийг тохируулна; амралтын өдөр нэмнэ', async () => {
    const res = await ctx
      .as('admin')
      .put(`/api/team/doctors/${b.doctor}/hours`)
      .send({ workHours: { mon: ['09:00', '13:00'], tue: ['09:00', '18:00'] } });
    expect(res.status).toBe(200);
    await ctx.as('admin').put(`/api/team/doctors/${b.doctor}/schedule/2026-12-16`).send({ isDayOff: true });
    const view = await ctx.as('admin').get(`/api/team/doctors/${b.doctor}/schedule`);
    expect(view.body.workHours).toEqual({ mon: ['09:00', '13:00'], tue: ['09:00', '18:00'] });
    expect(view.body.days.map((d: { workDate: string }) => d.workDate)).toContain('2026-12-16');
  });

  it('эхлэх цаг дуусахаас хойш бол татгалзана', async () => {
    const res = await ctx
      .as('admin')
      .put(`/api/team/doctors/${b.doctor}/hours`)
      .send({ workHours: { mon: ['13:00', '09:00'] } });
    expect(res.status).toBe(400);
  });
});
