import type { Db } from '../../db/client';
import { writeAudit, type Actor } from '../../lib/audit';
import { conflict, notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';
import * as apptRepo from '../appointments/appointments.repository';
import { assertOwnAppointment, mustFind } from '../appointments/appointments.service';
import { findPatient } from '../patients/patients.repository';
import * as repo from './visits.repository';

const actorOf = (s: StaffRow): Actor => ({ kind: 'staff', id: s.id });

/** `note` is the internal note (staff only); `advice` is shown to the patient. */
export interface VisitNotes {
  note?: string;
  advice?: string;
}

const notesPatch = (n: VisitNotes) => ({
  ...(n.note !== undefined ? { internalNote: n.note } : {}),
  ...(n.advice !== undefined ? { patientAdvice: n.advice } : {}),
});

export async function startVisit(db: Db, now: Date, actor: StaffRow, appointmentId: string) {
  return db.transaction(async (tx) => {
    const appt = await mustFind(tx, appointmentId);
    assertOwnAppointment(actor, appt);
    if (appt.status !== 'arrived') {
      throw conflict('not_arrived', 'Үйлчлүүлэгч ирсэн гэж тэмдэглэгдээгүй байна. Ресепшнээс "ирсэн" болгуулна уу.');
    }
    const visit = await repo.insertVisit(tx, {
      appointmentId: appt.id,
      patientId: appt.patientId,
      doctorId: appt.doctorId,
      startedAt: now,
    });
    await apptRepo.updateAppointment(tx, appt.id, { status: 'in_treatment' });
    await writeAudit(tx, actorOf(actor), 'visit.start', 'visit', visit.id, { appointmentId: appt.id });
    return visit;
  });
}

async function mustFindOwnVisit(
  tx: Parameters<typeof repo.findVisit>[0],
  actor: StaffRow,
  id: string,
  opts: { lock?: boolean } = {},
) {
  const visit = await repo.findVisit(tx, id, opts);
  if (!visit) throw notFound('Үзлэг олдсонгүй. Хуудсаа шинэчилнэ үү.');
  assertOwnAppointment(actor, visit);
  return visit;
}

/**
 * Rule 2, in one transaction: visit and appointment done, materials subtracted
 * (never below 0, low stock flagged), invoice when the price is above 0,
 * room set to cleaning, audit written.
 */
export async function finishVisit(db: Db, now: Date, actor: StaffRow, visitId: string, notes: VisitNotes = {}) {
  return db.transaction(async (tx) => {
    // The row lock makes a second, simultaneous finish wait and then see "done".
    const visit = await mustFindOwnVisit(tx, actor, visitId, { lock: true });
    if (visit.status === 'done') throw conflict('already_done', 'Энэ үзлэг аль хэдийн дууссан байна.');
    const appt = await mustFind(tx, visit.appointmentId);
    const service = await apptRepo.findService(tx, appt.serviceId);

    const finished = await repo.updateVisit(tx, visit.id, {
      status: 'done',
      finishedAt: now,
      ...notesPatch(notes),
    });
    await apptRepo.updateAppointment(tx, appt.id, { status: 'done' });

    const consumed = await repo.consumeServiceMaterials(tx, appt.serviceId);
    const lowStock = consumed
      .filter((m) => m.qty <= m.minQty)
      .map((m) => ({ id: m.id, name: m.name, qty: m.qty, minQty: m.minQty, unit: m.unit }));

    const price = service?.price ?? 0;
    const invoice =
      price > 0
        ? await repo.insertInvoice(tx, {
            patientId: appt.patientId,
            visitId: visit.id,
            total: price,
            createdBy: actor.id,
            createdAt: now,
          })
        : null;

    await repo.setRoomStatus(tx, appt.roomId, 'cleaning');
    await writeAudit(tx, actorOf(actor), 'visit.finish', 'visit', visit.id, {
      appointmentId: appt.id,
      invoiceId: invoice?.id ?? null,
      total: invoice?.total ?? 0,
      materials: consumed.map((m) => ({ id: m.id, used: m.used })),
      lowStock: lowStock.map((m) => m.id),
    });
    if (invoice) {
      await writeAudit(tx, actorOf(actor), 'invoice.create', 'invoice', invoice.id, { total: invoice.total });
    }
    return { visit: finished, invoice, lowStock };
  });
}

export async function updateNotes(db: Db, actor: StaffRow, visitId: string, notes: VisitNotes) {
  return db.transaction(async (tx) => {
    await mustFindOwnVisit(tx, actor, visitId, { lock: true });
    const visit = await repo.updateVisit(tx, visitId, notesPatch(notes));
    await writeAudit(tx, actorOf(actor), 'visit.note', 'visit', visitId, { fields: Object.keys(notesPatch(notes)) });
    return visit;
  });
}

/**
 * One visit for the doctor app: the patient with the allergy, both notes, and what
 * finishing will do (materials to be used and the invoice amount). Own visits only.
 */
export async function openVisit(db: Db, actor: StaffRow, visitId: string) {
  const visit = await mustFindOwnVisit(db, actor, visitId);
  const appt = await mustFind(db, visit.appointmentId);
  const [service, patient] = await Promise.all([
    apptRepo.findService(db, appt.serviceId),
    findPatient(db, visit.patientId),
  ]);
  if (!patient) throw notFound('Үйлчлүүлэгч олдсонгүй.');
  return {
    visit: {
      id: visit.id,
      appointmentId: visit.appointmentId,
      status: visit.status,
      internalNote: visit.internalNote,
      patientAdvice: visit.patientAdvice,
      startedAt: visit.startedAt,
      finishedAt: visit.finishedAt,
    },
    patient: { id: patient.id, fullName: patient.fullName, birthDate: patient.birthDate, allergy: patient.allergy },
    serviceName: service?.name ?? '',
    finish: {
      materials: await repo.listServiceMaterials(db, appt.serviceId),
      invoiceTotal: service?.price ?? 0,
    },
  };
}
