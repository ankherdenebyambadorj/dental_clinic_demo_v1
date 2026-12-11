import { api } from '../../lib/api';
import { ANY_DOCTOR, type BookingOptions, type Draft, type Slot } from './flow';

/** Server codes that mean "pick another time": the page goes back to the time step. */
export const TIME_ERROR_CODES = new Set([
  'slot_taken',
  'in_past',
  'sunday',
  'branch_closed',
  'outside_hours',
  'doctor_day_off',
  'outside_doctor_hours',
]);

export const fetchOptions = () => api<BookingOptions>('/public/booking-options');

export async function fetchSlots(d: Draft): Promise<Slot[]> {
  const params = new URLSearchParams({ branchId: d.branchId ?? '', serviceId: d.serviceId ?? '', date: d.date ?? '' });
  if (d.doctorId && d.doctorId !== ANY_DOCTOR) params.set('doctorId', d.doctorId);
  return (await api<{ slots: Slot[] }>(`/public/free-slots?${params}`)).slots;
}

export function submitBooking(d: Draft) {
  return api<{ appointment: { id: string; status: string; startsAt: string } }>('/public/bookings', {
    body: {
      branchId: d.branchId,
      serviceId: d.serviceId,
      doctorId: d.doctorId === ANY_DOCTOR ? null : d.doctorId,
      startsAt: d.slot?.startsAt,
      fullName: d.fullName.trim(),
      phone: d.phone.trim(),
    },
  });
}
