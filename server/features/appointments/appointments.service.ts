import type { Db, Executor } from '../../db/client';
import type { AppointmentStatus } from '../../db/schema';
import { writeAudit, type Actor } from '../../lib/audit';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors';
import { clinicDayRange, zonedToUtc } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';
import * as repo from './appointments.repository';
import { resolveSlot, withOverlapCheck } from './slot.service';

const staffActor = (s: StaffRow): Actor => ({ kind: 'staff', id: s.id });

export interface StaffCreateInput {
  patientId: string;
  doctorId: string;
  /** Missing: a free room of the doctor's branch. */
  roomId?: string;
  serviceId: string;
  startsAt: Date;
}

async function branchFor(tx: Parameters<typeof repo.findRoom>[0], input: StaffCreateInput): Promise<string> {
  if (input.roomId) {
    const room = await repo.findRoom(tx, input.roomId);
    if (!room) throw badRequest('invalid_room', 'Өрөө олдсонгүй. Өөр өрөө сонгоно уу.');
    return room.branchId;
  }
  const doctor = await repo.findDoctor(tx, input.doctorId);
  if (!doctor?.branchId) throw badRequest('invalid_doctor', 'Эмчийн салбар тохируулаагүй байна. Админд хандана уу.');
  return doctor.branchId;
}

/** Reception or admin books a confirmed appointment. */
export async function createByStaff(db: Db, now: Date, actor: StaffRow, input: StaffCreateInput) {
  return db.transaction(async (tx) => {
    const branchId = await branchFor(tx, input);
    if (!(await repo.patientExists(tx, input.patientId))) {
      throw badRequest('invalid_patient', 'Үйлчлүүлэгч олдсонгүй. Дахин сонгоно уу.');
    }
    const slot = await resolveSlot(tx, now, { ...input, branchId });
    const appointment = await withOverlapCheck(() =>
      repo.insertAppointment(tx, {
        ...slot,
        patientId: input.patientId,
        status: 'confirmed',
        source: 'staff',
        createdBy: actor.id,
      }),
    );
    await writeAudit(tx, staffActor(actor), 'appointment.create', 'appointment', appointment.id, {
      startsAt: slot.startsAt.toISOString(),
      source: 'staff',
    });
    return appointment;
  });
}

export async function listForDay(db: Db, actor: StaffRow, date: string) {
  const from = zonedToUtc(date, 0);
  const { end } = clinicDayRange(from);
  return repo.listDayDetails(db, from, end, actor.role === 'doctor' ? actor.id : undefined);
}

/** Upcoming online and app requests waiting for confirmation (60 days ahead). */
export async function listRequests(db: Db, now: Date, actor: StaffRow) {
  const rows = await repo.listDayDetails(
    db,
    now,
    new Date(now.getTime() + 60 * 24 * 3_600_000),
    actor.role === 'doctor' ? actor.id : undefined,
  );
  return rows.filter((a) => a.status === 'requested');
}

type Transition = { from: AppointmentStatus[]; message: string };

const TRANSITIONS = {
  confirm: { from: ['requested'], message: 'Зөвхөн хүсэлт төлөвтэй цагийг баталгаажуулна.' },
  arrive: { from: ['requested', 'confirmed'], message: 'Энэ цагийг "ирсэн" болгох боломжгүй.' },
} satisfies Record<string, Transition>;

export async function changeStatus(db: Db, now: Date, actor: StaffRow, id: string, action: keyof typeof TRANSITIONS) {
  return db.transaction(async (tx) => {
    const appt = await mustFind(tx, id);
    const t: Transition = TRANSITIONS[action];
    if (!t.from.includes(appt.status)) throw conflict('invalid_status', t.message);
    const status: AppointmentStatus = action === 'confirm' ? 'confirmed' : 'arrived';
    // The arrival time drives the "waiting N min" label on the today list.
    const updated = await repo.updateAppointment(
      tx,
      id,
      status === 'arrived' ? { status, arrivedAt: now } : { status },
    );
    await writeAudit(tx, staffActor(actor), `appointment.${action}`, 'appointment', id, { from: appt.status });
    return updated;
  });
}

export async function markNoShow(db: Db, now: Date, actor: StaffRow, id: string) {
  return db.transaction(async (tx) => {
    const appt = await mustFind(tx, id);
    if (!['requested', 'confirmed'].includes(appt.status) || appt.startsAt > now) {
      throw conflict('invalid_status', 'Цаг нь өнгөрөөгүй эсвэл өвчтөн ирсэн тул "ирээгүй" гэж тэмдэглэх боломжгүй.');
    }
    const updated = await repo.updateAppointment(tx, id, {
      status: 'cancelled',
      noShow: true,
      cancelReason: 'Ирээгүй',
      cancelledBy: 'staff',
      cancelledAt: now,
    });
    await writeAudit(tx, staffActor(actor), 'appointment.no_show', 'appointment', id);
    return updated;
  });
}

/** Staff may cancel at any time with a reason; reception then calls the patient. */
export async function cancelByStaff(db: Db, now: Date, actor: StaffRow, id: string, reason: string) {
  return db.transaction(async (tx) => {
    const appt = await mustFind(tx, id);
    if (!['requested', 'confirmed', 'arrived'].includes(appt.status)) {
      throw conflict('invalid_status', 'Эмчилгээ эхэлсэн, дууссан эсвэл цуцлагдсан цагийг цуцлах боломжгүй.');
    }
    const updated = await repo.updateAppointment(tx, id, {
      status: 'cancelled',
      cancelReason: reason,
      cancelledBy: 'staff',
      cancelledAt: now,
      informNeeded: true,
      staffChangedAt: now,
    });
    await writeAudit(tx, staffActor(actor), 'appointment.cancel', 'appointment', id, { by: 'staff' });
    return updated;
  });
}

export interface StaffMoveInput {
  startsAt: Date;
  reason: string;
  doctorId?: string;
  roomId?: string;
}

/** Validates the new slot, then moves the same row in one transaction. */
export async function moveByStaff(db: Db, now: Date, actor: StaffRow, id: string, input: StaffMoveInput) {
  return db.transaction((tx) => moveInTransaction(tx, now, actor, id, input));
}

/** The move itself, for callers that already hold a transaction (doctor transfer approval). */
export async function moveInTransaction(tx: Executor, now: Date, actor: StaffRow, id: string, input: StaffMoveInput) {
  const appt = await mustFind(tx, id);
  if (!['requested', 'confirmed'].includes(appt.status)) {
    throw conflict('invalid_status', 'Зөвхөн хүсэлт эсвэл баталгаажсан цагийг шилжүүлнэ.');
  }
  const slot = await resolveSlot(tx, now, {
    branchId: appt.branchId,
    serviceId: appt.serviceId,
    startsAt: input.startsAt,
    doctorId: input.doctorId ?? appt.doctorId,
    roomId: input.roomId,
    preferRoomId: appt.roomId,
    exceptAppointmentId: appt.id,
  });
  const updated = await withOverlapCheck(() =>
    repo.updateAppointment(tx, id, {
      ...slot,
      informNeeded: true,
      staffChangedAt: now,
      calledAt: null,
      snoozedUntil: null,
    }),
  );
  await writeAudit(tx, staffActor(actor), 'appointment.move', 'appointment', id, {
    by: 'staff',
    from: appt.startsAt.toISOString(),
    to: slot.startsAt.toISOString(),
  });
  return updated;
}

export async function mustFind(db: Parameters<typeof repo.findAppointment>[0], id: string) {
  const appt = await repo.findAppointment(db, id, { lock: true });
  if (!appt) throw notFound('Цаг захиалга олдсонгүй. Хуудсаа шинэчилнэ үү.');
  return appt;
}

/** Doctors only see and work on their own appointments. */
export function assertOwnAppointment(actor: StaffRow, appt: { doctorId: string }): void {
  if (actor.role === 'doctor' && appt.doctorId !== actor.id) {
    throw forbidden('not_your_appointment', 'Энэ цаг таны хуваарьт байхгүй.');
  }
}
