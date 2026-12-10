import { randomUUID } from 'node:crypto';
import type { Db } from '../db/client';
import {
  branches,
  materials,
  patientAccounts,
  patients,
  rooms,
  serviceMaterials,
  services,
  staff,
  type StaffRole,
} from '../db/schema';
import type { TestContext } from './harness';

export const WEEK_HOURS = {
  mon: ['09:00', '18:00'],
  tue: ['09:00', '18:00'],
  wed: ['09:00', '18:00'],
  thu: ['09:00', '18:00'],
  fri: ['09:00', '18:00'],
  sat: ['10:00', '15:00'],
} as Record<string, [string, string]>;

export interface Basics {
  branchId: string;
  room1: string;
  room2: string;
  admin: string;
  reception: string;
  doctor: string;
  doctor2: string;
  patient1: string;
  patient2: string;
  /** 30 minutes, 50,000₮, uses materials. */
  filling: string;
  /** 15 minutes, free. */
  consult: string;
  gloves: string;
  composite: string;
}

async function addStaff(ctx: TestContext, role: StaffRole, token: string, branchId: string | null) {
  const authUserId = randomUUID();
  const email = `${token}@example.com`;
  const [row] = await ctx.db
    .insert(staff)
    .values({ authUserId, email, role, branchId, fullName: `Туршилт ${token}` })
    .returning();
  ctx.signIn(token, { userId: authUserId, email, emailVerified: true });
  return row.id;
}

/** Fake clinic: one branch, two rooms, four staff (tokens admin/reception/doctor/doctor2), two patients. */
export async function seedBasics(ctx: TestContext): Promise<Basics> {
  const db: Db = ctx.db;
  const [branch] = await db
    .insert(branches)
    .values({ name: 'Төв салбар', address: 'Туршилтын гудамж 1', phone: '77001133', openingHours: WEEK_HOURS })
    .returning();
  const [r1, r2] = await db
    .insert(rooms)
    .values([
      { branchId: branch.id, name: '101' },
      { branchId: branch.id, name: '102' },
    ])
    .returning();
  const [p1, p2] = await db
    .insert(patients)
    .values([
      { fullName: 'Туршилт Бат', phone: '99110011', internalNote: 'ДОТООД ТЭМДЭГЛЭЛ' },
      { fullName: 'Туршилт Сараа', phone: '99110022' },
    ])
    .returning();
  const [filling, consult] = await db
    .insert(services)
    .values([
      { name: 'Ломбо', minutes: 30, price: 50_000 },
      { name: 'Зөвлөгөө', minutes: 15, price: 0 },
    ])
    .returning();
  const [gloves, composite] = await db
    .insert(materials)
    .values([
      { name: 'Бээлий', unit: 'хос', qty: 10, minQty: 5 },
      { name: 'Композит', unit: 'гр', qty: 1, minQty: 2 },
    ])
    .returning();
  await db.insert(serviceMaterials).values([
    { serviceId: filling.id, materialId: gloves.id, qty: 2 },
    { serviceId: filling.id, materialId: composite.id, qty: 3 },
  ]);
  return {
    branchId: branch.id,
    room1: r1.id,
    room2: r2.id,
    admin: await addStaff(ctx, 'admin', 'admin', null),
    reception: await addStaff(ctx, 'reception', 'reception', branch.id),
    doctor: await addStaff(ctx, 'doctor', 'doctor', branch.id),
    doctor2: await addStaff(ctx, 'doctor', 'doctor2', branch.id),
    patient1: p1.id,
    patient2: p2.id,
    filling: filling.id,
    consult: consult.id,
    gloves: gloves.id,
    composite: composite.id,
  };
}

/** Signs in a patient app user with token `token` and links it to `patientId`. */
export async function linkedPatient(ctx: TestContext, token: string, patientId: string): Promise<string> {
  const authUserId = randomUUID();
  ctx.signIn(token, { userId: authUserId, email: `${token}@example.com`, emailVerified: true });
  const [row] = await ctx.db
    .insert(patientAccounts)
    .values({ authUserId, email: `${token}@example.com`, phone: '99110011', status: 'linked', patientId })
    .returning();
  return row.id;
}

/** Reception books a confirmed appointment and returns its id. */
export async function book(
  ctx: TestContext,
  b: Basics,
  startsAt: string,
  extra: Partial<{ doctorId: string; roomId: string; patientId: string; serviceId: string }> = {},
): Promise<string> {
  const res = await ctx
    .as('reception')
    .post('/api/appointments')
    .send({
      patientId: extra.patientId ?? b.patient1,
      doctorId: extra.doctorId ?? b.doctor,
      roomId: extra.roomId ?? b.room1,
      serviceId: extra.serviceId ?? b.filling,
      startsAt,
    });
  if (res.status !== 201) throw new Error(`book failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.appointment.id as string;
}
