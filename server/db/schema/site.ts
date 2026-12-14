import { integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const tz = (name: string) => timestamp(name, { withTimezone: true });

export type SiteImageKind = 'gallery' | 'app';

export const siteImages = pgTable('site_images', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: text('kind').$type<SiteImageKind>().notNull(),
  path: text('path').notNull(),
  thumbPath: text('thumb_path').notNull(),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  caption: text('caption').notNull().default(''),
  createdBy: uuid('created_by').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
  removedAt: tz('removed_at'),
  removedBy: uuid('removed_by'),
});

export const patientPhotoConsents = pgTable('patient_photo_consents', {
  id: uuid('id').primaryKey().defaultRandom(),
  patientId: uuid('patient_id').notNull(),
  givenAt: tz('given_at').notNull().defaultNow(),
  recordedBy: uuid('recorded_by').notNull(),
  withdrawnAt: tz('withdrawn_at'),
  withdrawnBy: uuid('withdrawn_by'),
});

export const siteResults = pgTable('site_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  patientId: uuid('patient_id').notNull(),
  beforeFileId: uuid('before_file_id').notNull(),
  afterFileId: uuid('after_file_id').notNull(),
  beforePath: text('before_path').notNull(),
  afterPath: text('after_path').notNull(),
  title: text('title').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
  removedAt: tz('removed_at'),
  removedBy: uuid('removed_by'),
  removeReason: text('remove_reason'),
});
