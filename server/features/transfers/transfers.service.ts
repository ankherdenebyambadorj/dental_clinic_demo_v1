import { and, desc, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Db, Executor } from '../../db/client';
import { appointments, patients, staff, transferRequests } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { pgErrorInfo } from '../../db/client';
import type { StaffRow } from '../auth/auth.types';
import { assertOwnAppointment, moveInTransaction, mustFind } from '../appointments/appointments.service';
import { findDoctor } from '../appointments/appointments.repository';

const actorOf = (s: StaffRow) => ({ kind: 'staff' as const, id: s.id });

/** A doctor asks to hand one of their upcoming appointments to another doctor. */
export async function requestTransfer(
  db: Db,
  now: Date,
  actor: StaffRow,
  input: { appointmentId: string; toDoctorId: string; reason: string },
) {
  if (input.toDoctorId === actor.id) throw badRequest('same_doctor', 'Өөр эмчийг сонгоно уу.');
  return db.transaction(async (tx) => {
    const appt = await mustFind(tx, input.appointmentId);
    assertOwnAppointment(actor, appt);
    if (!['requested', 'confirmed'].includes(appt.status) || appt.startsAt <= now) {
      throw conflict('invalid_status', 'Зөвхөн ирээдүйн, эхлээгүй цагийг шилжүүлэх хүсэлт гаргана.');
    }
    const target = await findDoctor(tx, input.toDoctorId);
    if (!target) throw badRequest('invalid_doctor', 'Эмч олдсонгүй. Эмчээ дахин сонгоно уу.');
    try {
      const [row] = await tx
        .insert(transferRequests)
        .values({
          appointmentId: appt.id,
          fromDoctorId: actor.id,
          toDoctorId: target.id,
          reason: input.reason,
          createdAt: now,
        })
        .returning();
      await writeAudit(tx, actorOf(actor), 'transfer.request', 'appointment', appt.id, { requestId: row.id });
      return row;
    } catch (err) {
      if (pgErrorInfo(err).code === '23505') {
        throw conflict('already_requested', 'Энэ цагт шилжүүлэх хүсэлт аль хэдийн илгээгдсэн байна.');
      }
      throw err;
    }
  });
}

/** Reception and admin: pending requests with who, when and why. */
export async function listPending(db: Db) {
  const from = alias(staff, 'from_doctor');
  const to = alias(staff, 'to_doctor');
  return db
    .select({
      id: transferRequests.id,
      appointmentId: transferRequests.appointmentId,
      reason: transferRequests.reason,
      createdAt: transferRequests.createdAt,
      startsAt: appointments.startsAt,
      patientName: patients.fullName,
      fromDoctorName: from.fullName,
      toDoctorName: to.fullName,
    })
    .from(transferRequests)
    .innerJoin(appointments, eq(appointments.id, transferRequests.appointmentId))
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .innerJoin(from, eq(from.id, transferRequests.fromDoctorId))
    .innerJoin(to, eq(to.id, transferRequests.toDoctorId))
    .where(eq(transferRequests.status, 'pending'))
    .orderBy(desc(transferRequests.createdAt));
}

async function lockPending(tx: Executor, id: string) {
  const [row] = await tx.select().from(transferRequests).where(eq(transferRequests.id, id)).for('update');
  if (!row) throw notFound('Хүсэлт олдсонгүй.');
  if (row.status !== 'pending') throw conflict('already_decided', 'Энэ хүсэлтийг аль хэдийн шийдвэрлэсэн байна.');
  return row;
}

/**
 * Approval moves the appointment (same time) to the other doctor with every booking check;
 * a busy doctor is refused. The patient then gets an inform call, as with any staff change.
 */
export async function approve(db: Db, now: Date, actor: StaffRow, id: string) {
  return db.transaction(async (tx) => {
    const req = await lockPending(tx, id);
    const appt = await mustFind(tx, req.appointmentId);
    const moved = await moveInTransaction(tx, now, actor, appt.id, {
      startsAt: appt.startsAt,
      reason: 'Эмч шилжүүлэх хүсэлт',
      doctorId: req.toDoctorId,
    });
    const [row] = await tx
      .update(transferRequests)
      .set({ status: 'approved', decidedBy: actor.id, decidedAt: now })
      .where(and(eq(transferRequests.id, id), eq(transferRequests.status, 'pending')))
      .returning();
    await writeAudit(tx, actorOf(actor), 'transfer.approve', 'appointment', appt.id, { requestId: id });
    return { request: row, appointment: moved };
  });
}

export async function reject(db: Db, now: Date, actor: StaffRow, id: string, note: string) {
  return db.transaction(async (tx) => {
    const req = await lockPending(tx, id);
    const [row] = await tx
      .update(transferRequests)
      .set({ status: 'rejected', decidedBy: actor.id, decidedAt: now, decisionNote: note })
      .where(eq(transferRequests.id, id))
      .returning();
    await writeAudit(tx, actorOf(actor), 'transfer.reject', 'appointment', req.appointmentId, { requestId: id });
    return row;
  });
}
