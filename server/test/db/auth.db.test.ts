import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, staff, staffInvites } from '../../db/schema';
import { seedBasics, type Basics } from '../fixtures';
import { ADMIN_EMAIL, createTestContext, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
beforeEach(() => resetDb(ctx.db));

const NOT_STAFF = 'Таны эрх нээгдээгүй байна. Админдаа хандана уу.';

describe('Анхны админ', () => {
  it('ADMIN_EMAIL баталгаажсан, идэвхтэй админ байхгүй үед админ үүсгэнэ', async () => {
    ctx.signIn('owner', { userId: randomUUID(), email: ADMIN_EMAIL, emailVerified: true });
    const res = await ctx.as('owner').get('/api/me');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ kind: 'staff', staff: { role: 'admin', email: ADMIN_EMAIL } });
    const audits = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'staff.create_first_admin'));
    expect(audits).toHaveLength(1);
  });

  it('и-мэйл баталгаажаагүй бол админ болохгүй', async () => {
    ctx.signIn('owner', { userId: randomUUID(), email: ADMIN_EMAIL, emailVerified: false });
    const res = await ctx.as('owner').get('/api/me');
    expect(res.body.kind).toBe('none');
  });

  it('идэвхтэй админ аль хэдийн байвал дахин үүсгэхгүй', async () => {
    await seedBasics(ctx);
    ctx.signIn('owner', { userId: randomUUID(), email: ADMIN_EMAIL, emailVerified: true });
    const res = await ctx.as('owner').get('/api/me');
    expect(res.body.kind).toBe('none');
  });

  it('өөр и-мэйл админ болохгүй', async () => {
    ctx.signIn('other', { userId: randomUUID(), email: 'someone@example.com', emailVerified: true });
    expect((await ctx.as('other').get('/api/me')).body.kind).toBe('none');
  });
});

describe('Урилга', () => {
  let b: Basics;
  beforeEach(async () => {
    b = await seedBasics(ctx);
  });

  it('админ урьсан и-мэйлээр нэвтэрвэл тэр ажилтан болно', async () => {
    const invite = await ctx
      .as('admin')
      .post('/api/team/invites')
      .send({ email: 'New.Doctor@Example.com', role: 'doctor', branchId: b.branchId, fullName: 'Шинэ эмч' });
    expect(invite.status).toBe(201);

    ctx.signIn('newdoc', { userId: randomUUID(), email: 'new.doctor@example.com', emailVerified: true });
    const me = await ctx.as('newdoc').get('/api/me');
    expect(me.body).toMatchObject({ kind: 'staff', staff: { role: 'doctor', branchId: b.branchId } });
    const [inv] = await ctx.db.select().from(staffInvites);
    expect(inv.acceptedAt).not.toBeNull();
  });

  it('урилгагүй үл мэдэгдэх и-мэйл ажилтны эрх авахгүй', async () => {
    ctx.signIn('stranger', { userId: randomUUID(), email: 'stranger@example.com', emailVerified: true });
    expect((await ctx.as('stranger').get('/api/me')).body.kind).toBe('none');
    const res = await ctx.as('stranger').get('/api/appointments?date=2026-12-14');
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ code: 'not_staff', message: NOT_STAFF });
  });

  it('цуцалсан урилгаар нэвтэрч чадахгүй', async () => {
    const invite = await ctx.as('admin').post('/api/team/invites').send({ email: 'x@example.com', role: 'reception' });
    await ctx.as('admin').post(`/api/team/invites/${invite.body.invite.id}/revoke`);
    ctx.signIn('x', { userId: randomUUID(), email: 'x@example.com', emailVerified: true });
    expect((await ctx.as('x').get('/api/me')).body.kind).toBe('none');
  });

  it('баталгаажаагүй и-мэйл урилгаар ажилтан болохгүй', async () => {
    await ctx.as('admin').post('/api/team/invites').send({ email: 'y@example.com', role: 'reception' });
    ctx.signIn('y', { userId: randomUUID(), email: 'y@example.com', emailVerified: false });
    expect((await ctx.as('y').get('/api/me')).body.kind).toBe('none');
  });

  it('ресепшн болон эмч урилга үүсгэж чадахгүй', async () => {
    for (const token of ['reception', 'doctor']) {
      const res = await ctx.as(token).post('/api/team/invites').send({ email: 'z@example.com', role: 'admin' });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('no_permission');
    }
  });

  it('идэвхгүй болгосон ажилтан эрхгүй болно', async () => {
    const res = await ctx.as('admin').patch(`/api/team/staff/${b.doctor}`).send({ active: false });
    expect(res.status).toBe(200);
    const after = await ctx.as('doctor').get('/api/appointments?date=2026-12-14');
    expect(after.status).toBe(403);
    expect(after.body.code).toBe('not_staff');
  });

  it('нэвтрээгүй хүсэлтэд 401', async () => {
    const res = await ctx.api.get('/api/appointments?date=2026-12-14');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('unauthorized');
  });

  it('буруу токенд 401', async () => {
    const res = await ctx.as('nope').get('/api/me');
    expect(res.status).toBe(401);
  });

  it('урилга үүсгэхэд аудит бичнэ', async () => {
    await ctx.as('admin').post('/api/team/invites').send({ email: 'a@example.com', role: 'doctor' });
    const rows = await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'invite.create'));
    expect(rows).toHaveLength(1);
    const staffRows = await ctx.db.select().from(staff);
    expect(staffRows).toHaveLength(4);
  });
});
