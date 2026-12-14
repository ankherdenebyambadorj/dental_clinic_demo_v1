import type { OpeningHours } from '../../db/schema';
import { timeToMinutes, zonedParts } from '../../lib/time';

export type SlotRefusal =
  | 'invalid_range'
  | 'in_past'
  | 'sunday'
  | 'holiday'
  | 'branch_closed'
  | 'outside_hours'
  | 'doctor_day_off'
  | 'outside_doctor_hours';

export type OverlapRefusal = 'doctor_busy' | 'room_busy' | 'patient_busy';

/** A doctor_schedules row for the appointment's date, if any. */
export interface DoctorDay {
  isDayOff: boolean;
  startTime: string | null;
  endTime: string | null;
}

export const BOOKING_MESSAGES: Record<SlotRefusal | OverlapRefusal | 'no_free_doctor' | 'no_free_room', string> = {
  invalid_range: 'Эхлэх цаг дуусах цагаас өмнө байх ёстой. Цагаа дахин сонгоно уу.',
  in_past: 'Өнгөрсөн цагт захиалга өгөх боломжгүй. Ирээдүйн цаг сонгоно уу.',
  sunday: 'Ням гарагт эмнэлэг амарна. Өөр өдөр сонгоно уу.',
  holiday: 'Энэ өдөр нийтийн амралтын өдөр тул эмнэлэг амарна. Өөр өдөр сонгоно уу.',
  branch_closed: 'Салбар энэ өдөр ажиллахгүй. Өөр өдөр сонгоно уу.',
  outside_hours: 'Сонгосон цаг салбарын ажлын цагаас гадуур байна. Ажлын цагт багтах цаг сонгоно уу.',
  doctor_day_off: 'Эмч энэ өдөр амарна. Өөр өдөр эсвэл өөр эмч сонгоно уу.',
  outside_doctor_hours: 'Сонгосон цаг эмчийн ажлын цагаас гадуур байна. Өөр цаг сонгоно уу.',
  doctor_busy: 'Эмч энэ цагт өөр үйлчлүүлэгчтэй байна. Өөр цаг сонгоно уу.',
  room_busy: 'Өрөө энэ цагт завгүй байна. Өөр цаг эсвэл өөр өрөө сонгоно уу.',
  patient_busy: 'Үйлчлүүлэгч энэ цагт өөр захиалгатай байна. Өөр цаг сонгоно уу.',
  no_free_doctor: 'Энэ цагт сул эмч алга байна. Өөр цаг сонгоно уу.',
  no_free_room: 'Энэ цагт сул өрөө алга байна. Өөр цаг сонгоно уу.',
};

/** Time rules of booking rule 1. Overlaps are checked by the database. */
export function checkSlotTime(input: {
  startsAt: Date;
  endsAt: Date;
  now: Date;
  openingHours: OpeningHours;
  doctorDay: DoctorDay | null;
  /** The whole clinic is closed for a public holiday on this date. */
  holiday?: boolean;
}): SlotRefusal | null {
  const { startsAt, endsAt, now, openingHours, doctorDay } = input;
  if (endsAt <= startsAt) return 'invalid_range';
  if (startsAt < now) return 'in_past';

  const start = zonedParts(startsAt);
  const end = zonedParts(endsAt);
  if (start.weekday === 'sun') return 'sunday';
  if (input.holiday) return 'holiday';

  const hours = openingHours[start.weekday];
  if (!hours) return 'branch_closed';
  // An appointment that ends exactly at midnight has end.minutes === 0 on the next date.
  const endMinutes = end.date === start.date ? end.minutes : end.minutes + 24 * 60;
  if (start.minutes < timeToMinutes(hours[0]) || endMinutes > timeToMinutes(hours[1])) return 'outside_hours';

  if (doctorDay?.isDayOff) return 'doctor_day_off';
  if (doctorDay?.startTime && doctorDay.endTime) {
    if (start.minutes < timeToMinutes(doctorDay.startTime) || endMinutes > timeToMinutes(doctorDay.endTime)) {
      return 'outside_doctor_hours';
    }
  }
  return null;
}

const OVERLAP_CONSTRAINTS: Record<string, OverlapRefusal> = {
  appointments_no_doctor_overlap: 'doctor_busy',
  appointments_no_room_overlap: 'room_busy',
  appointments_no_patient_overlap: 'patient_busy',
};

export function overlapFromConstraint(constraint: string | undefined): OverlapRefusal | null {
  return (constraint && OVERLAP_CONSTRAINTS[constraint]) || null;
}

/**
 * The doctor's rules for one date: a dated row (day off or special hours) wins;
 * otherwise the weekly hours, where a missing weekday is a day off.
 * Empty weekly hours: only the branch hours apply.
 */
export function effectiveDoctorDay(
  override: DoctorDay | null,
  workHours: OpeningHours,
  weekday: string,
): DoctorDay | null {
  if (override) return override;
  if (Object.keys(workHours).length === 0) return null;
  const hours = workHours[weekday];
  return hours
    ? { isDayOff: false, startTime: hours[0], endTime: hours[1] }
    : { isDayOff: true, startTime: null, endTime: null };
}
