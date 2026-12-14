/** Shapes returned by the API for the doctor app. The server decides; these only describe the JSON. */
export type AppointmentStatus = 'requested' | 'confirmed' | 'arrived' | 'in_treatment' | 'done' | 'cancelled';

export interface DoctorAppointment {
  id: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  patientId: string;
  patientName: string;
  allergy: string;
  serviceName: string;
  roomName: string;
  visitId: string | null;
  visitStatus: 'in_progress' | 'done' | null;
}

export interface Gap {
  start: string;
  end: string;
  minutes: number;
}

export interface ScheduleDay {
  /** Clinic-local YYYY-MM-DD. */
  date: string;
  /** Working hours, or null on a day off. */
  hours: [string, string] | null;
  appointments: DoctorAppointment[];
  gaps: Gap[];
}

export interface DoctorProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  photoUrl: string | null;
  branchName: string | null;
  qualifications: string;
  experienceYears: number | null;
  workHours: Partial<Record<string, [string, string]>>;
}

export interface PatientItem {
  id: string;
  fullName: string;
  phone: string;
  birthDate: string | null;
  allergy: string;
}

/** What the doctor app keeps for the read-only offline view (no files, no notes). */
export interface DoctorData {
  profile: DoctorProfile;
  days: ScheduleDay[];
  patients: PatientItem[];
}

export interface VisitDetail {
  visit: {
    id: string;
    appointmentId: string;
    status: 'in_progress' | 'done';
    internalNote: string;
    patientAdvice: string;
    startedAt: string;
    finishedAt: string | null;
  };
  patient: { id: string; fullName: string; birthDate: string | null; allergy: string };
  serviceId: string | null;
  serviceName: string;
  /** This doctor's template for the service, or the clinic's; empty when none. */
  noteTemplate: string;
  finish: {
    invoiceTotal: number;
  };
}

export interface ToothRecord {
  id: string;
  tooth: number;
  surface: string;
  condition: string;
  note: string;
  createdAt: string;
}

export interface PlanStep {
  id: string;
  seq: number;
  tooth: number | null;
  status: 'planned' | 'done' | 'cancelled';
  price: number;
  serviceName: string | null;
  note: string;
}

export interface Plan {
  id: string;
  title: string;
  status: 'active' | 'done' | 'cancelled';
  steps: PlanStep[];
}

export interface FileItem {
  id: string;
  mimeType: string;
  sizeBytes: number;
  originalName: string;
  sharedWithPatient: boolean;
  createdAt: string;
  photoKind: 'before' | 'after' | null;
}

export interface HistoryItem {
  id: string;
  startsAt: string;
  status: AppointmentStatus;
  serviceName: string;
  visitId: string | null;
  visitStatus: 'in_progress' | 'done' | null;
}
