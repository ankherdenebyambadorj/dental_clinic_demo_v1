export type Role = 'admin' | 'reception' | 'doctor';
export type AppointmentStatus = 'requested' | 'confirmed' | 'arrived' | 'in_treatment' | 'done' | 'cancelled';
export type WeekHours = Partial<Record<'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun', [string, string]>>;

export interface StaffMe {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  branchId: string | null;
  photoPath: string | null;
  phone: string | null;
  /** Doctors: shown on the website doctor card. */
  qualifications: string;
  experienceYears: number | null;
  /** Own weekly work days and hours; empty until set. */
  workHours?: WeekHours;
  /** Admin and reception without hours yet: ask on sign-in. */
  needsWorkHours?: boolean;
}

export interface DayAppointment {
  id: string;
  branchId: string;
  roomId: string;
  doctorId: string;
  patientId: string;
  serviceId: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  source: 'staff' | 'online' | 'patient';
  noShow: boolean;
  cancelReason: string | null;
  informNeeded: boolean;
  /** ⚠️ repeated no-shows or late cancels; the server always sends it, older fixtures may not. */
  needsReview?: boolean;
  arrivedAt: string | null;
  callResult: 'no_answer' | 'coming' | 'cancel' | null;
  patientName: string;
  patientPhone: string;
  allergy: string;
  serviceName: string;
  price: number;
  doctorName: string;
  roomName: string;
  visitId: string | null;
  visitStartedAt: string | null;
  visitFinishedAt: string | null;
  invoiceId: string | null;
}

export interface Room {
  id: string;
  branchId: string;
  name: string;
  status: 'ready' | 'cleaning' | 'out_of_service';
  active: boolean;
  /** The doctor the room is named after; null uses `name`. */
  doctorId: string | null;
}

export interface Branch {
  id: string;
  name: string;
  address: string;
  phone: string | null;
  openingHours: WeekHours;
  active: boolean;
  clockLatitude: number | null;
  clockLongitude: number | null;
  clockRadiusM: number;
}

export interface Service {
  id: string;
  name: string;
  minutes: number;
  price: number;
  active: boolean;
  /** Step 3D: the clinic's visit-note template; doctors may keep an own version. */
  noteTemplate?: string;
}

export interface DirectoryStaff {
  id: string;
  fullName: string;
  role: Role;
  branchId: string | null;
  photoUrl: string | null;
  workHours: WeekHours;
}

export interface PatientListItem {
  id: string;
  fullName: string;
  phone: string;
  birthDate: string | null;
  allergy: string;
  balance: number;
}

export interface InvoiceRow {
  id: string;
  patientId: string;
  patientName: string;
  visitId: string | null;
  total: number;
  paid: number;
  refunded: number;
  balance: number;
  createdAt: string;
  voidedAt: string | null;
}

export interface Badges {
  home: number;
  flaggedBookings: number;
  patients: number;
  payments: number;
}

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  requested: 'Хүсэлт',
  confirmed: 'Баталгаажсан',
  arrived: 'Ирсэн',
  in_treatment: 'Эмчилгээнд',
  done: 'Дууссан',
  cancelled: 'Цуцалсан',
};

export const ROLE_LABELS: Record<Role, string> = { admin: 'Админ', reception: 'Ресепшн', doctor: 'Эмч' };
