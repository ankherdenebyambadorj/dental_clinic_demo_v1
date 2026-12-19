import { bigint, boolean, date, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const tz = (name: string) => timestamp(name, { withTimezone: true });

/** QPay payments are recorded by the system after QPay confirms them; staff take the other three. */
export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'qpay';
export type PhotoKind = 'before' | 'after';
export type FileMimeType = 'image/jpeg' | 'image/png' | 'application/pdf' | 'application/dicom';

export const invoices = pgTable('invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  patientId: uuid('patient_id').notNull(),
  visitId: uuid('visit_id'),
  /** Set for an invoice of a service bundle (no visit). */
  bundleId: uuid('bundle_id'),
  total: integer('total').notNull(),
  createdBy: uuid('created_by'),
  createdAt: tz('created_at').notNull().defaultNow(),
  voidedAt: tz('voided_at'),
  voidReason: text('void_reason'),
});

export const payments = pgTable('payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').notNull(),
  amount: integer('amount').notNull(),
  method: text('method').$type<PaymentMethod>().notNull(),
  /** Null only for QPay (recorded by the system). */
  receivedBy: uuid('received_by'),
  createdAt: tz('created_at').notNull().defaultNow(),
  voidedAt: tz('voided_at'),
  voidReason: text('void_reason'),
});

export const refunds = pgTable('refunds', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').notNull(),
  amount: integer('amount').notNull(),
  reason: text('reason').notNull(),
  refundedBy: uuid('refunded_by').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const files = pgTable('files', {
  id: uuid('id').primaryKey().defaultRandom(),
  patientId: uuid('patient_id').notNull(),
  visitId: uuid('visit_id'),
  storagePath: text('storage_path').notNull(),
  mimeType: text('mime_type').$type<FileMimeType>().notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  originalName: text('original_name').notNull().default(''),
  sharedWithPatient: boolean('shared_with_patient').notNull().default(false),
  photoKind: text('photo_kind').$type<PhotoKind>(),
  uploadedBy: uuid('uploaded_by').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
  voidedAt: tz('voided_at'),
  voidReason: text('void_reason'),
});

export const fileAccessLog = pgTable('file_access_log', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  fileId: uuid('file_id').notNull(),
  staffId: uuid('staff_id'),
  patientAccountId: uuid('patient_account_id'),
  action: text('action').$type<'view' | 'download'>().notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export type AuditActorKind = 'staff' | 'patient' | 'public' | 'system';

export const auditLog = pgTable('audit_log', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  actorKind: text('actor_kind').$type<AuditActorKind>().notNull(),
  actorId: uuid('actor_id'),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: text('entity_id'),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const rateLimitHits = pgTable('rate_limit_hits', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  bucket: text('bucket').notNull(),
  keyHash: text('key_hash').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export type RefundRequestStatus = 'pending' | 'approved' | 'rejected';

export const refundRequests = pgTable('refund_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').notNull(),
  amount: integer('amount').notNull(),
  reason: text('reason').notNull(),
  requestedBy: uuid('requested_by').notNull(),
  requestedAt: tz('requested_at').notNull().defaultNow(),
  status: text('status').$type<RefundRequestStatus>().notNull().default('pending'),
  decidedBy: uuid('decided_by'),
  decidedAt: tz('decided_at'),
  decisionNote: text('decision_note').notNull().default(''),
  refundId: uuid('refund_id'),
});

/** QR upload from a staff phone: only the token hash is stored; one patient, one creator, short life. */
export const uploadLinks = pgTable('upload_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  tokenHash: text('token_hash').notNull(),
  patientId: uuid('patient_id').notNull(),
  visitId: uuid('visit_id'),
  createdBy: uuid('created_by').notNull(),
  expiresAt: tz('expires_at').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const instalmentPlans = pgTable('instalment_plans', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').notNull(),
  basePaid: integer('base_paid').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
  voidedAt: tz('voided_at'),
  voidedBy: uuid('voided_by'),
  voidReason: text('void_reason'),
});

export const instalments = pgTable('instalments', {
  id: uuid('id').primaryKey().defaultRandom(),
  planId: uuid('plan_id').notNull(),
  seq: integer('seq').notNull(),
  dueDate: date('due_date', { mode: 'string' }).notNull(),
  amount: integer('amount').notNull(),
});

export const patientLinkCodes = pgTable('patient_link_codes', {
  id: uuid('id').primaryKey().defaultRandom(),
  codeHash: text('code_hash').notNull(),
  patientId: uuid('patient_id').notNull(),
  /** The staff member who made the code; null for an SMS code the patient asked for. */
  createdBy: uuid('created_by'),
  expiresAt: tz('expires_at').notNull(),
  usedAt: tz('used_at'),
  usedByAccount: uuid('used_by_account'),
  /** 'link': 8 digits for a Google account. 'sign_in': 6 digits from reception. 'sms': 6 digits by SMS. */
  kind: text('kind').$type<'link' | 'sign_in' | 'sms'>().notNull().default('link'),
  createdAt: tz('created_at').notNull().defaultNow(),
});
