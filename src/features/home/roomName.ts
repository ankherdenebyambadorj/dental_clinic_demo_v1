import type { DayAppointment, Room } from '../../lib/types';

/** A room is busy only while a treatment runs in it; there is no separate cleaning step. */
export const roomBusy = (room: Room, appts: DayAppointment[]) =>
  appts.some((a) => a.roomId === room.id && a.status === 'in_treatment');
