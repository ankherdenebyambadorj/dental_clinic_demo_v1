import { boolean, pgTable, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const tz = (name: string) => timestamp(name, { withTimezone: true });

/** Step 3E: a parent sees a child's records. Ended with a reason, never deleted. */
export const familyLinks = pgTable('family_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  parentPatientId: uuid('parent_patient_id').notNull(),
  childPatientId: uuid('child_patient_id').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
  endedAt: tz('ended_at'),
  endedBy: uuid('ended_by'),
  endReason: text('end_reason'),
});

/** One rating per finished visit. */
export const visitRatings = pgTable('visit_ratings', {
  visitId: uuid('visit_id').primaryKey(),
  patientId: uuid('patient_id').notNull(),
  doctorId: uuid('doctor_id').notNull(),
  stars: smallint('stars').notNull(),
  comment: text('comment').notNull().default(''),
  publishConsent: boolean('publish_consent').notNull().default(false),
  createdAt: tz('created_at').notNull().defaultNow(),
  /** Step 3F: shown on the website once approved (needs the patient's consent). */
  approvedAt: tz('approved_at'),
  approvedBy: uuid('approved_by'),
});
