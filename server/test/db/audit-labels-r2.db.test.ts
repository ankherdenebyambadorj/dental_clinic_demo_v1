import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, staff } from '../../db/schema';
import { linkedPatient, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

type Entry = { action: string; label: string; actorName: string };
const entries = async () => (await ctx.as('admin').get('/api/audit')).body.entries as Entry[];

describe('Аудит: үйлдлийн нэр ба хэн хийсэн (R2.12)', () => {
  it('мөр бүр монгол нэртэй, тайлан татсныг «Тайлан татсан» гэнэ', async () => {
    await ctx.db.insert(auditLog).values({
      actorKind: 'staff',
      actorId: b.admin,
      action: 'report.export',
      entity: 'report',
      entityId: null,
      details: {},
    });
    const list = await entries();
    expect(list.find((e) => e.action === 'report.export')?.label).toBe('Тайлан татсан');
    for (const e of list) expect(e.label).toMatch(/[А-Яа-яӨөҮү]/);
  });

  it('нэргүй ажилтан, өвчтөн, вэбсайт, системийн мөр бүр хэн гэдгийг харуулна', async () => {
    await ctx.db.update(staff).set({ fullName: '' }).where(eq(staff.id, b.reception));
    const accountId = await linkedPatient(ctx, 'patient', b.patient1);
    const base = { entity: 'x', entityId: null, details: {} };
    await ctx.db.insert(auditLog).values([
      { ...base, actorKind: 'staff', actorId: b.reception, action: 'patient.update' },
      { ...base, actorKind: 'patient', actorId: accountId, action: 'patient.preferences' },
      { ...base, actorKind: 'public', actorId: null, action: 'appointment.create' },
      { ...base, actorKind: 'system', actorId: null, action: 'booking_rules.apply' },
    ]);
    const list = await entries();
    const by = (action: string) => list.find((e) => e.action === action)?.actorName;
    expect(by('patient.update')).toBe('Ресепшн (reception@example.com)');
    expect(by('patient.preferences')).toBe('Өвчтөн: Туршилт Бат');
    expect(by('appointment.create')).toBe('Вэбсайт (нэвтрээгүй)');
    expect(by('booking_rules.apply')).toBe('Систем');
    for (const e of list) expect(e.actorName.trim()).not.toBe('');
  });

  it('ресепшн аудит харах эрхгүй', async () => {
    expect((await ctx.as('reception').get('/api/audit')).status).toBe(403);
  });
});
