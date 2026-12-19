import type { DayAppointment, DirectoryStaff, Room } from '../../lib/types';

/** "Болд эмчийн өрөө" after the assigned doctor's given name (the last word); otherwise the room's own name. */
export function roomTitle(room: Room, staff: DirectoryStaff[]): string {
  const doctor = room.doctorId ? staff.find((s) => s.id === room.doctorId) : undefined;
  const given = doctor?.fullName.trim().split(/\s+/).pop();
  return given ? `${given} эмчийн өрөө` : room.name;
}

/** A room is busy only while a treatment runs in it; there is no separate cleaning step. */
export const roomBusy = (room: Room, appts: DayAppointment[]) =>
  appts.some((a) => a.roomId === room.id && a.status === 'in_treatment');
