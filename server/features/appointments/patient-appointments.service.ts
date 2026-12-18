import type { Db } from '../../db/client';
import { writeAudit, type Actor } from '../../lib/audit';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { getSettingsAt } from '../settings/rule-changes.service';
import * as repo from './appointments.repository';
import { decidePatientCancel, decidePatientMove, LATE_CANCEL_REASON_REQUIRED } from './patient-policy';
import { resolveSlot, withOverlapCheck } from './slot.service';
import type { AppointmentSource } from '../../db/schema';
import type { Executor } from '../../db/client';

export interface RequestInput {
  branchId: string;
  serviceId: string;
  doctorId?: string | null;
  startsAt: Date;
}

/**
 * A booking from the patient app or the public booking page. Only free slots are accepted, so it
 * is confirmed at once. After repeated no-shows or late cancels it is flagged (⚠️) for reception.
 */
export async function createRequest(
  tx: Executor,
  now: Date,
  actor: Actor,
  patientId: string,
  source: Exclude<AppointmentSource, 'staff'>,
  input: RequestInput,
) {
  const settings = await getSettingsAt(tx, now);
  const slot = await resolveSlot(tx, now, input);
  const since = new Date(now.getTime() - settings.noShowWindowDays * 86_400_000);
  const needsReview = (await repo.countStrikes(tx, patientId, since)) >= settings.noShowLimit;
  const appointment = await withOverlapCheck(() =>
    repo.insertAppointment(tx, { ...slot, patientId, status: 'confirmed', source, needsReview }),
  );
  await writeAudit(tx, actor, 'appointment.create', 'appointment', appointment.id, {
    startsAt: slot.startsAt.toISOString(),
    source,
    needsReview,
  });
  return appointment;
}

async function findOwn(tx: Executor, patientId: string, id: string) {
  const appt = await repo.findAppointment(tx, id, { lock: true });
  if (!appt || appt.patientId !== patientId) throw notFound('Цаг захиалга олдсонгүй. Хуудсаа шинэчилнэ үү.');
  return appt;
}

export async function cancelByPatient(
  db: Db,
  now: Date,
  actor: Actor,
  patientId: string,
  id: string,
  reason: string | undefined,
) {
  return db.transaction(async (tx) => {
    const appt = await findOwn(tx, patientId, id);
    const settings = await getSettingsAt(tx, now);
    const decision = decidePatientCancel({ status: appt.status, startsAt: appt.startsAt, now, rules: settings });
    if (decision.kind === 'refused') throw conflict(decision.code, decision.message);
    if (decision.kind === 'with_reason' && !reason) throw badRequest('reason_required', LATE_CANCEL_REASON_REQUIRED);
    const late = decision.kind === 'with_reason';
    const updated = await repo.updateAppointment(tx, id, {
      status: 'cancelled',
      lateCancel: late,
      cancelReason: reason || 'Үйлчлүүлэгч цуцалсан',
      cancelledBy: 'patient',
      cancelledAt: now,
    });
    await writeAudit(tx, actor, 'appointment.cancel', 'appointment', id, { by: 'patient', lateCancel: late });
    return updated;
  });
}

/** Validates the new slot first, then swaps in one transaction. The new time stays confirmed. */
export async function moveByPatient(db: Db, now: Date, actor: Actor, patientId: string, id: string, startsAt: Date) {
  return db.transaction(async (tx) => {
    const appt = await findOwn(tx, patientId, id);
    const settings = await getSettingsAt(tx, now);
    const decision = decidePatientMove({
      status: appt.status,
      startsAt: appt.startsAt,
      now,
      moveCount: appt.moveCount,
      rules: settings,
    });
    if (decision.kind === 'refused') throw conflict(decision.code, decision.message);
    const slot = await resolveSlot(tx, now, {
      branchId: appt.branchId,
      serviceId: appt.serviceId,
      startsAt,
      doctorId: appt.doctorId,
      preferRoomId: appt.roomId,
      exceptAppointmentId: appt.id,
    });
    const updated = await withOverlapCheck(() =>
      repo.updateAppointment(tx, id, {
        ...slot,
        status: 'confirmed',
        moveCount: appt.moveCount + 1,
        calledAt: null,
        snoozedUntil: null,
      }),
    );
    await writeAudit(tx, actor, 'appointment.move', 'appointment', id, {
      by: 'patient',
      from: appt.startsAt.toISOString(),
      to: slot.startsAt.toISOString(),
    });
    return updated;
  });
}
