import { boolean, integer, pgTable, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const APPOINTMENT_STATUSES = ['requested', 'confirmed', 'arrived', 'in_treatment', 'done', 'cancelled'] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export const CALL_RESULTS = ['no_answer', 'coming', 'cancel'] as const;
export type CallResult = (typeof CALL_RESULTS)[number];
export type AppointmentSource = 'staff' | 'online' | 'patient';

const tz = (name: string) => timestamp(name, { withTimezone: true });

export const appointments = pgTable('appointments', {
  id: uuid('id').primaryKey().defaultRandom(),
  branchId: uuid('branch_id').notNull(),
  roomId: uuid('room_id').notNull(),
  doctorId: uuid('doctor_id').notNull(),
  patientId: uuid('patient_id').notNull(),
  serviceId: uuid('service_id').notNull(),
  startsAt: tz('starts_at').notNull(),
  endsAt: tz('ends_at').notNull(),
  status: text('status').$type<AppointmentStatus>().notNull().default('requested'),
  source: text('source').$type<AppointmentSource>().notNull(),
  lateCancel: boolean('late_cancel').notNull().default(false),
  noShow: boolean('no_show').notNull().default(false),
  moveCount: integer('move_count').notNull().default(0),
  cancelReason: text('cancel_reason'),
  cancelledBy: text('cancelled_by').$type<'patient' | 'staff'>(),
  cancelledAt: tz('cancelled_at'),
  needsReview: boolean('needs_review').notNull().default(false),
  informNeeded: boolean('inform_needed').notNull().default(false),
  staffChangedAt: tz('staff_changed_at'),
  calledAt: tz('called_at'),
  arrivedAt: tz('arrived_at'),
  callResult: text('call_result').$type<CallResult>(),
  snoozedUntil: tz('snoozed_until'),
  createdBy: uuid('created_by'),
  createdAt: tz('created_at').notNull().defaultNow(),
  updatedAt: tz('updated_at').notNull().defaultNow(),
});

export const visits = pgTable('visits', {
  id: uuid('id').primaryKey().defaultRandom(),
  appointmentId: uuid('appointment_id').notNull(),
  patientId: uuid('patient_id').notNull(),
  doctorId: uuid('doctor_id').notNull(),
  status: text('status').$type<'in_progress' | 'done'>().notNull().default('in_progress'),
  internalNote: text('internal_note').notNull().default(''),
  /** Shown to the patient; the internal note never is. */
  patientAdvice: text('patient_advice').notNull().default(''),
  startedAt: tz('started_at').notNull().defaultNow(),
  finishedAt: tz('finished_at'),
});

export const toothRecords = pgTable('tooth_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  patientId: uuid('patient_id').notNull(),
  visitId: uuid('visit_id'),
  tooth: smallint('tooth').notNull(),
  surface: text('surface').notNull().default(''),
  condition: text('condition').notNull(),
  note: text('note').notNull().default(''),
  createdBy: uuid('created_by').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
  voidedAt: tz('voided_at'),
  voidReason: text('void_reason'),
});

export const treatmentPlans = pgTable('treatment_plans', {
  id: uuid('id').primaryKey().defaultRandom(),
  patientId: uuid('patient_id').notNull(),
  doctorId: uuid('doctor_id').notNull(),
  title: text('title').notNull(),
  status: text('status').$type<'draft' | 'active' | 'done' | 'cancelled'>().notNull().default('draft'),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const treatmentSteps = pgTable('treatment_steps', {
  id: uuid('id').primaryKey().defaultRandom(),
  planId: uuid('plan_id').notNull(),
  serviceId: uuid('service_id'),
  tooth: smallint('tooth'),
  seq: integer('seq').notNull().default(1),
  status: text('status').$type<'planned' | 'done' | 'cancelled'>().notNull().default('planned'),
  price: integer('price').notNull().default(0),
  note: text('note').notNull().default(''),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const freeGapOffers = pgTable('free_gap_offers', {
  id: uuid('id').primaryKey().defaultRandom(),
  doctorId: uuid('doctor_id').notNull(),
  startsAt: tz('starts_at').notNull(),
  endsAt: tz('ends_at').notNull(),
  dismissedAt: tz('dismissed_at'),
  dismissedBy: uuid('dismissed_by'),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export type TransferStatus = 'pending' | 'approved' | 'rejected';

export const transferRequests = pgTable('transfer_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  appointmentId: uuid('appointment_id').notNull(),
  fromDoctorId: uuid('from_doctor_id').notNull(),
  toDoctorId: uuid('to_doctor_id').notNull(),
  reason: text('reason').notNull(),
  status: text('status').$type<TransferStatus>().notNull().default('pending'),
  decidedBy: uuid('decided_by'),
  decidedAt: tz('decided_at'),
  decisionNote: text('decision_note').notNull().default(''),
  createdAt: tz('created_at').notNull().defaultNow(),
});
