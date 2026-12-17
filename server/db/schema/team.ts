import { boolean, date, integer, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const tz = (name: string) => timestamp(name, { withTimezone: true });

export const announcements = pgTable('announcements', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  pinned: boolean('pinned').notNull().default(false),
  createdBy: uuid('created_by').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
  removedAt: tz('removed_at'),
  removedBy: uuid('removed_by'),
});

export const announcementReads = pgTable(
  'announcement_reads',
  {
    announcementId: uuid('announcement_id').notNull(),
    staffId: uuid('staff_id').notNull(),
    readAt: tz('read_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.announcementId, t.staffId] })],
);

export const staffNotes = pgTable('staff_notes', {
  id: uuid('id').primaryKey().defaultRandom(),
  patientId: uuid('patient_id').notNull(),
  appointmentId: uuid('appointment_id'),
  fileId: uuid('file_id'),
  toStaffId: uuid('to_staff_id').notNull(),
  body: text('body').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
  readAt: tz('read_at'),
});

export type StaffRequestKind = 'leave' | 'swap';
export type StaffRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export const staffRequests = pgTable('staff_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  staffId: uuid('staff_id').notNull(),
  kind: text('kind').$type<StaffRequestKind>().notNull(),
  workDate: date('work_date', { mode: 'string' }).notNull(),
  swapStaffId: uuid('swap_staff_id'),
  reason: text('reason').notNull(),
  status: text('status').$type<StaffRequestStatus>().notNull().default('pending'),
  decidedBy: uuid('decided_by'),
  decidedAt: tz('decided_at'),
  decideNote: text('decide_note').notNull().default(''),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const timeEntries = pgTable('time_entries', {
  id: uuid('id').primaryKey().defaultRandom(),
  staffId: uuid('staff_id').notNull(),
  clockIn: tz('clock_in').notNull(),
  clockOut: tz('clock_out'),
  branchId: uuid('branch_id'),
  inAccuracyM: integer('in_accuracy_m'),
  outAccuracyM: integer('out_accuracy_m'),
  autoClosed: boolean('auto_closed').notNull().default(false),
  correctedBy: uuid('corrected_by'),
  correctedAt: tz('corrected_at'),
  correctionReason: text('correction_reason'),
});

export const tvLinks = pgTable('tv_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  tokenHash: text('token_hash').notNull(),
  branchId: uuid('branch_id').notNull(),
  label: text('label').notNull().default(''),
  createdBy: uuid('created_by').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
  revokedAt: tz('revoked_at'),
  revokedBy: uuid('revoked_by'),
});
