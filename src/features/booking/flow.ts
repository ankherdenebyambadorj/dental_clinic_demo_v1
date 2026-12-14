import { isOpenOn, validateName, validatePhone, type Hours } from './format';

export const ANY_DOCTOR = 'any';

export interface Branch {
  id: string;
  name: string;
  address: string;
  phone: string | null;
  hours: Hours;
}
export interface Service {
  id: string;
  name: string;
  minutes: number;
  price: number;
}
export interface Doctor {
  id: string;
  fullName: string;
  branchId: string | null;
  photoUrl: string | null;
  /** From the doctor's own profile; empty or null until filled in. */
  qualifications: string;
  experienceYears: number | null;
}
export interface BookingOptions {
  branches: Branch[];
  services: Service[];
  doctors: Doctor[];
}
export interface Slot {
  startsAt: string;
  time: string;
}

export interface Draft {
  branchId: string | null;
  serviceId: string | null;
  /** A doctor id or ANY_DOCTOR. */
  doctorId: string | null;
  date: string | null;
  slot: Slot | null;
  fullName: string;
  phone: string;
}

export const EMPTY_DRAFT: Draft = {
  branchId: null,
  serviceId: null,
  doctorId: null,
  date: null,
  slot: null,
  fullName: '',
  phone: '',
};

export const STEPS = ['branch', 'service', 'doctor', 'date', 'time', 'name', 'phone', 'confirm'] as const;
export type Step = (typeof STEPS)[number] | 'done';

function answered(step: Step, d: Draft): boolean {
  switch (step) {
    case 'branch':
      return d.branchId !== null;
    case 'service':
      return d.serviceId !== null;
    case 'doctor':
      return d.doctorId !== null;
    case 'date':
      return d.date !== null;
    case 'time':
      return d.slot !== null;
    case 'name':
      return validateName(d.fullName) === null;
    case 'phone':
      return validatePhone(d.phone) === null;
    default:
      return false;
  }
}

/** The first unanswered step after `from`; the confirm step when all are answered. */
export function nextStep(from: Step, d: Draft): Step {
  const start = STEPS.indexOf(from as (typeof STEPS)[number]) + 1;
  return STEPS.slice(start).find((s) => !answered(s, d)) ?? 'confirm';
}

/** Keeps the doctor and date only if they still fit the new branch; the time always depends on it. */
export function chooseBranch(d: Draft, branchId: string, options: BookingOptions): Draft {
  if (d.branchId === branchId) return d;
  const branch = options.branches.find((b) => b.id === branchId);
  const doctor = options.doctors.find((x) => x.id === d.doctorId);
  const doctorFits = d.doctorId === ANY_DOCTOR || doctor?.branchId === branchId;
  const dateFits = d.date !== null && branch !== undefined && isOpenOn(branch.hours, d.date);
  return {
    ...d,
    branchId,
    doctorId: doctorFits ? d.doctorId : null,
    date: dateFits ? d.date : null,
    slot: null,
  };
}

/** The service length and the doctor change which times are free. */
export const chooseService = (d: Draft, serviceId: string): Draft =>
  d.serviceId === serviceId ? d : { ...d, serviceId, slot: null };
export const chooseDoctor = (d: Draft, doctorId: string): Draft =>
  d.doctorId === doctorId ? d : { ...d, doctorId, slot: null };
export const chooseDate = (d: Draft, date: string): Draft => (d.date === date ? d : { ...d, date, slot: null });
