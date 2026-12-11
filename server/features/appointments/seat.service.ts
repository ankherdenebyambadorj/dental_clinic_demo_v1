import { and, asc, eq, ne } from 'drizzle-orm';
import type { Db, Executor } from '../../db/client';
import { appointments, rooms } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { badRequest, conflict } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';
import { insertVisit } from '../visits/visits.repository';
import * as repo from './appointments.repository';
import { assertOwnAppointment, mustFind } from './appointments.service';
import { withOverlapCheck } from './slot.service';

export const SEAT_MESSAGES = {
  not_arrived: 'Үйлчлүүлэгч ирсэн гэж тэмдэглэгдээгүй байна. Эхлээд "Ирсэн" дарна уу.',
  room_cleaning: 'Өрөө цэвэрлэгдэж байна. Сул өрөө сонгох эсвэл өрөөг "Бэлэн" болгоно уу.',
  room_busy_now: 'Өрөөнд өөр үйлчлүүлэгч эмчилгээнд байна. Сул өрөө сонгоно уу.',
  invalid_room: 'Өрөө олдсонгүй эсвэл ашиглах боломжгүй. Өөр өрөө сонгоно уу.',
} as const;

async function roomInTreatment(db: Executor, roomId: string, exceptId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: appointments.id })
    .from(appointments)
    .where(and(eq(appointments.roomId, roomId), eq(appointments.status, 'in_treatment'), ne(appointments.id, exceptId)))
    .limit(1);
  return Boolean(row);
}

/** Ready rooms of the appointment's branch with nobody in treatment. */
export async function freeRoomsFor(db: Db, actor: StaffRow, appointmentId: string) {
  const appt = await mustFind(db, appointmentId);
  assertOwnAppointment(actor, appt);
  const candidates = await db
    .select()
    .from(rooms)
    .where(and(eq(rooms.branchId, appt.branchId), eq(rooms.active, true), eq(rooms.status, 'ready')))
    .orderBy(asc(rooms.name));
  const free = [];
  for (const room of candidates) if (!(await roomInTreatment(db, room.id, appt.id))) free.push(room);
  return free;
}

/** "Өрөөнд оруулах": the arrived patient goes into a ready, empty room and the visit starts. */
export async function seatPatient(db: Db, now: Date, actor: StaffRow, appointmentId: string, roomId?: string) {
  return db.transaction(async (tx) => {
    const appt = await mustFind(tx, appointmentId);
    assertOwnAppointment(actor, appt);
    if (appt.status !== 'arrived') throw conflict('not_arrived', SEAT_MESSAGES.not_arrived);
    const room = await repo.findRoom(tx, roomId ?? appt.roomId);
    if (!room || room.branchId !== appt.branchId || room.status === 'out_of_service') {
      throw badRequest('invalid_room', SEAT_MESSAGES.invalid_room);
    }
    if (room.status === 'cleaning') throw conflict('room_cleaning', SEAT_MESSAGES.room_cleaning);
    if (await roomInTreatment(tx, room.id, appt.id)) throw conflict('room_busy_now', SEAT_MESSAGES.room_busy_now);

    const actor_ = { kind: 'staff' as const, id: actor.id };
    if (room.id !== appt.roomId) {
      await withOverlapCheck(() => repo.updateAppointment(tx, appt.id, { roomId: room.id }));
      await writeAudit(tx, actor_, 'appointment.room_change', 'appointment', appt.id, {
        from: appt.roomId,
        to: room.id,
      });
    }
    const visit = await insertVisit(tx, {
      appointmentId: appt.id,
      patientId: appt.patientId,
      doctorId: appt.doctorId,
      startedAt: now,
    });
    await repo.updateAppointment(tx, appt.id, { status: 'in_treatment' });
    await writeAudit(tx, actor_, 'visit.start', 'visit', visit.id, { appointmentId: appt.id, roomId: room.id });
    return visit;
  });
}
