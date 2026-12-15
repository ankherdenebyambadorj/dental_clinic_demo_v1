/** Shapes returned by /api/me/*. The server decides; these only describe the JSON. */
export type CancelAction = 'free' | 'with_reason' | 'call_reception' | 'none';
export type MoveAction = 'allowed' | 'call_reception' | 'none';

export interface Appointment {
  id: string;
  startsAt: string;
  endsAt: string;
  status: 'requested' | 'confirmed' | 'arrived' | 'in_treatment' | 'done' | 'cancelled';
  branchName: string;
  doctorName: string;
  serviceName: string;
  moveCount: number;
  lateCancel: boolean;
  changedByClinic: boolean;
  cancelReason: string | null;
  actions: { cancel: CancelAction; move: MoveAction; freeUntil: string | null; note: string | null };
}

export interface Invoice {
  id: string;
  total: number;
  paid: number;
  refunded: number;
  balance: number;
  createdAt: string;
  /** From the instalment schedule reception made, or null. */
  nextPayment: NextPayment | null;
}

export interface NextPayment {
  dueDate: string;
  amount: number;
  overdue: boolean;
}

export interface Treatment {
  plans: {
    id: string;
    title: string;
    status: 'active' | 'done' | 'cancelled';
    createdAt: string;
    doctorName: string;
    steps: {
      id: string;
      seq: number;
      tooth: number | null;
      status: 'planned' | 'done' | 'cancelled';
      serviceName: string | null;
      /** Approximate price of the step. */
      price: number;
    }[];
  }[];
  progress: { done: number; total: number };
  /** The first step still to do in an active plan. */
  next: { planTitle: string; serviceName: string | null; tooth: number | null; price: number } | null;
  history: {
    visitId: string;
    date: string;
    doctorName: string;
    serviceName: string;
    /** The doctor's advice for the patient (never the internal note). */
    advice: string;
    teeth: { tooth: number; surface: string; condition: string }[];
  }[];
}

export interface Rules {
  freeHours: number;
  lockHours: number;
  maxMoves: number;
  texts: string[];
  howToPay: string[];
  /** New rules that start soon or started in the last two weeks. */
  notice?: { effectiveFrom: string; upcoming: boolean; texts: string[] } | null;
}

export interface PatientFile {
  id: string;
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf' | 'application/dicom';
  sizeBytes: number;
  originalName: string;
  createdAt: string;
}

export interface BookingOptions {
  branches: { id: string; name: string; address: string; hours: Record<string, [string, string]> }[];
  services: { id: string; name: string; minutes: number; price: number }[];
  doctors: { id: string; fullName: string; branchId: string | null }[];
}

export interface LinkedPatient {
  id: string;
  fullName: string;
  phone: string;
}

/** Everything the offline copy holds. Files are never part of it. */
export interface PatientData {
  patient: LinkedPatient;
  appointments: Appointment[];
  invoices: Invoice[];
  treatment: Treatment;
  rules: Rules;
  remindersEnabled: boolean;
  /** QPay switched on by the clinic: invoices can be paid from the app. */
  qpayEnabled?: boolean;
}

export const STATUS_LABELS: Record<Appointment['status'], string> = {
  requested: 'Хүлээгдэж буй',
  confirmed: 'Баталгаажсан',
  arrived: 'Ирсэн',
  in_treatment: 'Эмчилгээнд',
  done: 'Дууссан',
  cancelled: 'Цуцлагдсан',
};

export const LATE_CANCEL_LABEL = 'Оройтсон цуцлалт';
