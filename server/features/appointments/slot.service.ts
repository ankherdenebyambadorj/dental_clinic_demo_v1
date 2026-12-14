import type { Executor } from '../../db/client';
import type { OpeningHours } from '../../db/schema';
import { pgErrorInfo } from '../../db/client';
import { AppError, badRequest, conflict } from '../../lib/errors';
import { addMinutes, zonedParts } from '../../lib/time';
import {
  BOOKING_MESSAGES,
  checkSlotTime,
  effectiveDoctorDay,
  overlapFromConstraint,
  type DoctorDay,
} from './booking-rules';
import { isHoliday } from '../holidays/holidays.repository';
import * as repo from './appointments.repository';

export interface SlotRequest {
  branchId: string;
  serviceId: string;
  startsAt: Date;
  /** Missing: pick a free doctor of the branch. */
  doctorId?: string | null;
  /** Missing: pick a free room of the branch (the preferred one first). */
  roomId?: string | null;
  preferRoomId?: string;
  /** The appointment being moved: its own time does not count as busy. */
  exceptAppointmentId?: string;
}

export interface ResolvedSlot {
  branchId: string;
  serviceId: string;
  doctorId: string;
  roomId: string;
  startsAt: Date;
  endsAt: Date;
}

const refuse = (code: keyof typeof BOOKING_MESSAGES) => badRequest(code, BOOKING_MESSAGES[code]);

/**
 * Booking rule 1: branch hours, not in the past, closed on Sunday, doctor days off.
 * Overlaps are re-checked by the database exclusion constraints on save.
 */
export async function resolveSlot(db: Executor, now: Date, req: SlotRequest): Promise<ResolvedSlot> {
  const branch = await repo.findBranch(db, req.branchId);
  if (!branch) throw badRequest('invalid_branch', 'Салбар олдсонгүй. Салбараа дахин сонгоно уу.');
  const service = await repo.findService(db, req.serviceId);
  if (!service) throw badRequest('invalid_service', 'Үйлчилгээ олдсонгүй. Үйлчилгээгээ дахин сонгоно уу.');

  const startsAt = req.startsAt;
  const endsAt = addMinutes(startsAt, service.minutes);
  const { date: workDate, weekday } = zonedParts(startsAt);
  const holiday = await isHoliday(db, workDate);
  const timeCheck = (doctorDay: DoctorDay | null) =>
    checkSlotTime({ startsAt, endsAt, now, openingHours: branch.openingHours, doctorDay, holiday });

  const branchRefusal = timeCheck(null);
  if (branchRefusal) throw refuse(branchRefusal);

  const doctorDay = async (doctor: { id: string; workHours: OpeningHours }) =>
    effectiveDoctorDay(await repo.findDoctorDay(db, doctor.id, workDate), doctor.workHours, weekday);
  let doctorId: string;
  if (req.doctorId) {
    const doctor = await repo.findDoctor(db, req.doctorId);
    if (!doctor) throw badRequest('invalid_doctor', 'Эмч олдсонгүй. Эмчээ дахин сонгоно уу.');
    const refusal = timeCheck(await doctorDay(doctor));
    if (refusal) throw refuse(refusal);
    doctorId = doctor.id;
  } else {
    doctorId = await pickFreeDoctor(db, branch.id, startsAt, endsAt, doctorDay, timeCheck);
  }

  let roomId: string;
  if (req.roomId) {
    const room = await repo.findRoom(db, req.roomId);
    if (!room || room.branchId !== branch.id || room.status === 'out_of_service') {
      throw badRequest('invalid_room', 'Өрөө олдсонгүй эсвэл ашиглах боломжгүй. Өөр өрөө сонгоно уу.');
    }
    roomId = room.id;
  } else {
    const room = await repo.findFreeRoom(db, branch.id, startsAt, endsAt, {
      preferRoomId: req.preferRoomId,
      exceptAppointmentId: req.exceptAppointmentId,
    });
    if (!room) throw conflict('no_free_room', BOOKING_MESSAGES.no_free_room);
    roomId = room.id;
  }
  return { branchId: branch.id, serviceId: service.id, doctorId, roomId, startsAt, endsAt };
}

async function pickFreeDoctor(
  db: Executor,
  branchId: string,
  startsAt: Date,
  endsAt: Date,
  doctorDay: (doctor: { id: string; workHours: OpeningHours }) => Promise<DoctorDay | null>,
  timeCheck: (d: DoctorDay | null) => string | null,
): Promise<string> {
  for (const doctor of await repo.listBranchDoctors(db, branchId)) {
    if (timeCheck(await doctorDay(doctor))) continue;
    if (await repo.isDoctorFree(db, doctor.id, startsAt, endsAt)) return doctor.id;
  }
  throw conflict('no_free_doctor', BOOKING_MESSAGES.no_free_doctor);
}

/** Turns an exclusion-constraint violation into a Mongolian 409. */
export async function withOverlapCheck<T>(save: () => Promise<T>): Promise<T> {
  try {
    return await save();
  } catch (err) {
    if (err instanceof AppError) throw err;
    const info = pgErrorInfo(err);
    const overlap = info.code === '23P01' ? overlapFromConstraint(info.constraint) : null;
    if (overlap) throw conflict(overlap, BOOKING_MESSAGES[overlap]);
    throw err;
  }
}
