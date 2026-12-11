import { and, desc, eq } from 'drizzle-orm';
import type { Db, Executor } from '../../db/client';
import { appointments, invoices, rooms, services, staff, visits } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { conflict, forbidden } from '../../lib/errors';
import { clinicDayRange } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';
import { invoiceTotals } from '../payments/payments.repository';
import { invoiceBalance } from '../payments/money-rules';
import { assertCanSeePatient } from './patients.access';
import * as repo from './patients.repository';

export function search(db: Db, actor: StaffRow, now: Date, q: string, filter: repo.PatientFilter) {
  return repo.searchPatients(db, q, {
    doctorId: actor.role === 'doctor' ? actor.id : undefined,
    filter,
    day: clinicDayRange(now),
  });
}

async function assertPhoneFree(db: Executor, phone: string, exceptId?: string) {
  const same = (await repo.findPatientsByPhone(db, phone)).filter((p) => p.id !== exceptId);
  if (same.length) {
    throw conflict('duplicate_phone', 'Энэ утасны дугаартай үйлчлүүлэгч бүртгэлтэй байна. Хайлтаас сонгоно уу.');
  }
}

export async function create(
  db: Db,
  actor: StaffRow,
  input: { fullName: string; phone: string; birthDate?: string | null; allergy?: string },
) {
  return db.transaction(async (tx) => {
    await assertPhoneFree(tx, input.phone);
    const patient = await repo.insertPatient(tx, { ...input, birthDate: input.birthDate ?? null });
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'patient.create', 'patient', patient.id);
    return patient;
  });
}

export interface PatientPatch {
  fullName?: string;
  phone?: string;
  birthDate?: string | null;
  allergy?: string;
}

/** Reception and admin edit everything; a doctor only the allergy of their own patient. */
export async function update(db: Db, actor: StaffRow, id: string, input: PatientPatch) {
  return db.transaction(async (tx) => {
    await assertCanSeePatient(tx, actor, id);
    if (actor.role === 'doctor' && Object.keys(input).some((k) => k !== 'allergy')) {
      throw forbidden('no_permission', 'Эмч зөвхөн харшлын мэдээллийг засна. Бусдыг ресепшнээр засуулна уу.');
    }
    if (input.phone) await assertPhoneFree(tx, input.phone, id);
    const patient = await repo.updatePatient(tx, id, input);
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'patient.update', 'patient', id, {
      fields: Object.keys(input),
    });
    return patient;
  });
}

/** Appointments, visits and invoices of one patient, newest first. */
export async function history(db: Db, actor: StaffRow, id: string) {
  await assertCanSeePatient(db, actor, id);
  const appts = await db
    .select({
      id: appointments.id,
      startsAt: appointments.startsAt,
      status: appointments.status,
      cancelReason: appointments.cancelReason,
      serviceName: services.name,
      doctorName: staff.fullName,
      roomName: rooms.name,
      visitNote: visits.internalNote,
      visitId: visits.id,
      visitStatus: visits.status,
    })
    .from(appointments)
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .innerJoin(staff, eq(staff.id, appointments.doctorId))
    .innerJoin(rooms, eq(rooms.id, appointments.roomId))
    .leftJoin(visits, eq(visits.appointmentId, appointments.id))
    .where(
      and(eq(appointments.patientId, id), actor.role === 'doctor' ? eq(appointments.doctorId, actor.id) : undefined),
    )
    .orderBy(desc(appointments.startsAt));
  const bills =
    actor.role === 'doctor'
      ? []
      : await Promise.all(
          (await db.select().from(invoices).where(eq(invoices.patientId, id)).orderBy(desc(invoices.createdAt))).map(
            async (i) => {
              const totals = await invoiceTotals(db, i.id);
              return { ...i, ...totals, balance: invoiceBalance({ total: i.total, ...totals }) };
            },
          ),
        );
  return { appointments: appts, invoices: bills };
}

export async function addTooth(
  db: Db,
  actor: StaffRow,
  patientId: string,
  input: { tooth: number; condition: string; surface?: string; note?: string; visitId?: string },
) {
  return db.transaction(async (tx) => {
    await assertCanSeePatient(tx, actor, patientId);
    const record = await repo.insertTooth(tx, {
      patientId,
      tooth: input.tooth,
      condition: input.condition,
      surface: input.surface ?? '',
      note: input.note ?? '',
      visitId: input.visitId ?? null,
      createdBy: actor.id,
    });
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'tooth.create', 'tooth_record', record.id, {
      patientId,
      tooth: input.tooth,
    });
    return record;
  });
}
