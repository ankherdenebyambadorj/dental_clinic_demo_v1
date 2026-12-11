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
  patientName: string;
  patientPhone: string;
  allergy: string;
  serviceName: string;
  price: number;
  doctorName: string;
  roomName: string;
  visitId: string | null;
  invoiceId: string | null;
}

export interface Room {
  id: string;
  branchId: string;
  name: string;
  status: 'ready' | 'cleaning' | 'out_of_service';
  active: boolean;
}

export interface Branch {
  id: string;
  name: string;
  address: string;
  phone: string | null;
  openingHours: WeekHours;
  active: boolean;
}

export interface Service {
  id: string;
  name: string;
  minutes: number;
  price: number;
  active: boolean;
  materials: { materialId: string; qty: number }[];
}

export interface Material {
  id: string;
  name: string;
  unit: string;
  qty: number;
  minQty: number;
  active: boolean;
  lowStock: boolean;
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
  bookings: number;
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
