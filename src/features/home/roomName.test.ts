import { describe, expect, it } from 'vitest';
import type { DayAppointment, DirectoryStaff, Room } from '../../lib/types';
import { roomBusy, roomTitle } from './roomName';

const room: Room = { id: 'r1', branchId: 'b', name: '101', status: 'ready', active: true, doctorId: null };
const bold = { id: 'd1', fullName: 'Демо Эмч Болд', role: 'doctor' } as DirectoryStaff;

describe('Өрөөний нэр эмчээр', () => {
  it('эмч оноосон бол "Болд эмчийн өрөө", эс бөгөөс өрөөний нэр', () => {
    expect(roomTitle({ ...room, doctorId: 'd1' }, [bold])).toBe('Болд эмчийн өрөө');
    expect(roomTitle(room, [bold])).toBe('101');
    // An assigned doctor missing from the directory (switched off): fall back to the room name.
    expect(roomTitle({ ...room, doctorId: 'gone' }, [bold])).toBe('101');
  });
});

describe('Өрөөний төлөв', () => {
  it('тэр өрөөнд эмчилгээ явж байвал завгүй, эс бөгөөс сул', () => {
    const appt = (status: DayAppointment['status'], roomId = 'r1') => ({ roomId, status }) as DayAppointment;
    expect(roomBusy(room, [appt('in_treatment')])).toBe(true);
    expect(roomBusy(room, [appt('arrived'), appt('done'), appt('in_treatment', 'r2')])).toBe(false);
  });
});
