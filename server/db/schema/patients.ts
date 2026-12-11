import { boolean, date, integer, numeric, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export type PatientAccountStatus = 'pending' | 'linked' | 'rejected';

export const patients = pgTable('patients', {
  id: uuid('id').primaryKey().defaultRandom(),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  birthDate: date('birth_date'),
  internalNote: text('internal_note').notNull().default(''),
  allergy: text('allergy').notNull().default(''),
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
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const materials = pgTable('materials', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  unit: text('unit').notNull(),
  qty: numeric('qty', { precision: 12, scale: 2, mode: 'number' }).notNull().default(0),
  minQty: numeric('min_qty', { precision: 12, scale: 2, mode: 'number' }).notNull().default(0),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const serviceMaterials = pgTable(
  'service_materials',
  {
    serviceId: uuid('service_id').notNull(),
    materialId: uuid('material_id').notNull(),
    qty: numeric('qty', { precision: 12, scale: 2, mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.serviceId, t.materialId] })],
);

export const stockReceipts = pgTable('stock_receipts', {
  id: uuid('id').primaryKey().defaultRandom(),
  materialId: uuid('material_id').notNull(),
  qty: numeric('qty', { precision: 12, scale: 2, mode: 'number' }).notNull(),
  receivedBy: uuid('received_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
