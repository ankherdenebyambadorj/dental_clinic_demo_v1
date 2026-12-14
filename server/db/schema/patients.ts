import { boolean, date, integer, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export type PatientAccountStatus = 'pending' | 'linked' | 'rejected';

export const patients = pgTable('patients', {
  id: uuid('id').primaryKey().defaultRandom(),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  birthDate: date('birth_date'),
  internalNote: text('internal_note').notNull().default(''),
  allergy: text('allergy').notNull().default(''),
  nextDoctorNote: text('next_doctor_note').notNull().default(''),
  nextDoctorNoteBy: uuid('next_doctor_note_by'),
  nextDoctorNoteAt: timestamp('next_doctor_note_at', { withTimezone: true }),
  smsOptOut: boolean('sms_opt_out').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const patientAccounts = pgTable('patient_accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  authUserId: uuid('auth_user_id').notNull(),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull(),
  fullName: text('full_name').notNull().default(''),
  status: text('status').$type<PatientAccountStatus>().notNull().default('pending'),
  patientId: uuid('patient_id'),
  reviewedBy: uuid('reviewed_by'),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  remindersEnabled: boolean('reminders_enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const services = pgTable('services', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  minutes: integer('minutes').notNull(),
  price: integer('price').notNull(),
  active: boolean('active').notNull().default(true),
  /** Step 3D: the clinic's note template for this service; each doctor may keep an own version. */
  noteTemplate: text('note_template').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const servicePriceHistory = pgTable('service_price_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  serviceId: uuid('service_id').notNull(),
  oldPrice: integer('old_price').notNull(),
  newPrice: integer('new_price').notNull(),
  changedBy: uuid('changed_by').notNull(),
  changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
});

export const serviceBundles = pgTable('service_bundles', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  price: integer('price').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const serviceBundleItems = pgTable(
  'service_bundle_items',
  {
    bundleId: uuid('bundle_id').notNull(),
    serviceId: uuid('service_id').notNull(),
  },
  (t) => [primaryKey({ columns: [t.bundleId, t.serviceId] })],
);
