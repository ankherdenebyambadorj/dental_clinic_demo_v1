import type { Db } from '../../db/client';
import { writeAudit, type Actor } from '../../lib/audit';
import { conflict, notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';
import * as apptRepo from '../appointments/appointments.repository';
import { assertOwnAppointment, mustFind } from '../appointments/appointments.service';
import * as repo from './visits.repository';

const actorOf = (s: StaffRow): Actor => ({ kind: 'staff', id: s.id });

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

async function mustFindOwnVisit(tx: Parameters<typeof repo.findVisit>[0], actor: StaffRow, id: string) {
  const visit = await repo.findVisit(tx, id);
  if (!visit) throw notFound('Үзлэг олдсонгүй. Хуудсаа шинэчилнэ үү.');
  assertOwnAppointment(actor, visit);
  return visit;
}

/**
 * Rule 2, in one transaction: visit and appointment done, materials subtracted
 * (never below 0, low stock flagged), invoice when the price is above 0,
 * room set to cleaning, audit written.
 */
export async function finishVisit(db: Db, now: Date, actor: StaffRow, visitId: string, note: string | undefined) {
  return db.transaction(async (tx) => {
    const visit = await mustFindOwnVisit(tx, actor, visitId);
    if (visit.status === 'done') throw conflict('already_done', 'Энэ үзлэг аль хэдийн дууссан байна.');
    const appt = await mustFind(tx, visit.appointmentId);
    const service = await apptRepo.findService(tx, appt.serviceId);

    const finished = await repo.updateVisit(tx, visit.id, {
      status: 'done',
      finishedAt: now,
      ...(note !== undefined ? { internalNote: note } : {}),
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

export async function updateNote(db: Db, actor: StaffRow, visitId: string, note: string) {
  return db.transaction(async (tx) => {
    await mustFindOwnVisit(tx, actor, visitId);
    const visit = await repo.updateVisit(tx, visitId, { internalNote: note });
    await writeAudit(tx, actorOf(actor), 'visit.note', 'visit', visitId);
    return visit;
  });
}
