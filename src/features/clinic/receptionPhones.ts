import type { Clinic } from './useClinic';

export interface ReceptionPhone {
  label: string;
  phone: string;
}

/**
 * Phones for "Ресепшн рүү залгах": each branch with its own phone, or the clinic phone when
 * the branch has none. An empty list means the button is hidden.
 */
export function receptionPhones(clinic: Pick<Clinic, 'name' | 'phone' | 'branches'>): ReceptionPhone[] {
  if (clinic.branches.length === 0) return clinic.phone ? [{ label: clinic.name, phone: clinic.phone }] : [];
  return clinic.branches.flatMap((b) => {
    const phone = b.phone ?? clinic.phone;
    return phone ? [{ label: b.name, phone }] : [];
  });
}
