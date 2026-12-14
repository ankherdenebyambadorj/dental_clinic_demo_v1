import { jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const tz = (name: string) => timestamp(name, { withTimezone: true });

export const doctorNoteTemplates = pgTable(
  'doctor_note_templates',
  {
    doctorId: uuid('doctor_id').notNull(),
    serviceId: uuid('service_id').notNull(),
    text: text('text').notNull(),
    updatedAt: tz('updated_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.doctorId, t.serviceId] })],
);

export type PrescriptionItem = { drug: string; dose: string; instructions: string };

export const prescriptions = pgTable('prescriptions', {
  id: uuid('id').primaryKey().defaultRandom(),
  visitId: uuid('visit_id').notNull(),
  patientId: uuid('patient_id').notNull(),
  doctorId: uuid('doctor_id').notNull(),
  items: jsonb('items').$type<PrescriptionItem[]>().notNull(),
  note: text('note').notNull().default(''),
  createdAt: tz('created_at').notNull().defaultNow(),
  voidedAt: tz('voided_at'),
  voidReason: text('void_reason'),
});
