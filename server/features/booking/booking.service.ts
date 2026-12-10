import { and, asc, eq, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { branches, patients, services, staff } from '../../db/schema';
import { PUBLIC_ACTOR, writeAudit } from '../../lib/audit';
import { conflict } from '../../lib/errors';
import { countOpenRequestsByPhone } from '../appointments/appointments.repository';
import { createRequest } from '../appointments/patient-appointments.service';

export const MAX_OPEN_REQUESTS_PER_PHONE = 2;

export async function bookingOptions(db: Db) {
  const b = await db
    .select({ id: branches.id, name: branches.name, address: branches.address, hours: branches.openingHours })
    .from(branches)
    .where(eq(branches.active, true))
    .orderBy(asc(branches.name));
  const s = await db
    .select({ id: services.id, name: services.name, minutes: services.minutes, price: services.price })
    .from(services)
    .where(eq(services.active, true))
    .orderBy(asc(services.name));
  const d = await db
    .select({ id: staff.id, fullName: staff.fullName, branchId: staff.branchId })
    .from(staff)
    .where(and(eq(staff.role, 'doctor'), eq(staff.active, true)))
    .orderBy(asc(staff.fullName));
  return { branches: b, services: s, doctors: d };
}

export interface OnlineBookingInput {
  branchId: string;
  serviceId: string;
  doctorId?: string | null;
  startsAt: Date;
  fullName: string;
  phone: string;
}

/** Rule 7: no sign-in; at most 2 open requests per phone. */
export async function bookOnline(db: Db, now: Date, input: OnlineBookingInput) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'booking:' + input.phone}))`);
    if ((await countOpenRequestsByPhone(tx, input.phone, now)) >= MAX_OPEN_REQUESTS_PER_PHONE) {
      throw conflict(
        'too_many_open_requests',
        `Энэ дугаараас ${MAX_OPEN_REQUESTS_PER_PHONE} хүсэлт хүлээгдэж байна. Эмнэлэг баталгаажуулахыг хүлээнэ үү, эсвэл утсаар холбогдоно уу.`,
      );
    }
    const patient = await findOrCreatePatient(tx, input.fullName, input.phone);
    return createRequest(tx, now, PUBLIC_ACTOR, patient.id, 'online', input);
  });
}

async function findOrCreatePatient(
  tx: Parameters<Parameters<Db['transaction']>[0]>[0],
  fullName: string,
  phone: string,
) {
  const [existing] = await tx
    .select({ id: patients.id })
    .from(patients)
    .where(and(eq(patients.phone, phone), sql`lower(${patients.fullName}) = lower(${fullName})`))
    .limit(1);
  if (existing) return existing;
  const [created] = await tx.insert(patients).values({ fullName, phone }).returning({ id: patients.id });
  await writeAudit(tx, PUBLIC_ACTOR, 'patient.create', 'patient', created.id, { source: 'online' });
  return created;
}
