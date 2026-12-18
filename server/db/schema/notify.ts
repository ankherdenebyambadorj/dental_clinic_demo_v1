import { integer, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const tz = (name: string) => timestamp(name, { withTimezone: true });

/** One row per SMS reminder. The message text is not stored (it holds the patient's name). */
export const smsLog = pgTable('sms_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Set for reminders; null for a sign-in code. */
  appointmentId: uuid('appointment_id'),
  patientId: uuid('patient_id').notNull(),
  kind: text('kind').$type<'reminder_1d' | 'sign_in_code'>().notNull().default('reminder_1d'),
  segments: integer('segments').notNull(),
  price: integer('price').notNull(),
  status: text('status').$type<'sending' | 'sent' | 'failed'>().notNull().default('sending'),
  providerId: text('provider_id').notNull().default(''),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const pushSubscriptions = pgTable('push_subscriptions', {
  id: uuid('id').primaryKey().defaultRandom(),
  patientAccountId: uuid('patient_account_id').notNull(),
  endpoint: text('endpoint').notNull(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
  revokedAt: tz('revoked_at'),
});

export const pushLog = pgTable(
  'push_log',
  {
    appointmentId: uuid('appointment_id').notNull(),
    kind: text('kind').$type<'soon'>().notNull().default('soon'),
    sent: integer('sent').notNull().default(0),
    createdAt: tz('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.appointmentId, t.kind] })],
);
