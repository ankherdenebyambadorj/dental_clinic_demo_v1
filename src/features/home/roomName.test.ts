import { describe, expect, it } from 'vitest';
import type { DayAppointment, Room } from '../../lib/types';
import { roomBusy } from './roomName';

const room: Room = { id: 'r1', branchId: 'b', name: '101', status: 'ready', active: true, doctorId: null };
describe('Өрөө завгүй эсэх (өрөөний таб)', () => {
  it('тэр өрөөнд эмчилгээ явж байвал завгүй, эс бөгөөс сул', () => {
    const appt = (status: DayAppointment['status'], roomId = 'r1') => ({ roomId, status }) as DayAppointment;
    expect(roomBusy(room, [appt('in_treatment')])).toBe(true);
    expect(roomBusy(room, [appt('arrived'), appt('done'), appt('in_treatment', 'r2')])).toBe(false);
  });
});
