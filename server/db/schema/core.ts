import { sql } from 'drizzle-orm';
import { DEFAULT_SMS_TEMPLATE } from '../../features/notify/sms-text';
import { boolean, date, integer, jsonb, numeric, pgTable, text, time, timestamp, uuid } from 'drizzle-orm/pg-core';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export type StaffRole = 'admin' | 'reception' | 'doctor';
export type RoomStatus = 'ready' | 'cleaning' | 'out_of_service';
/** Keys mon..sat; each value is ["HH:MM", "HH:MM"]. A missing day is closed. */
export type OpeningHours = Partial<Record<string, [string, string]>>;

export const branches = pgTable('branches', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  address: text('address').notNull().default(''),
  phone: text('phone'),
  openingHours: jsonb('opening_hours')
    .$type<OpeningHours>()
    .notNull()
    .default(sql`'{}'::jsonb`),
  active: boolean('active').notNull().default(true),
  /** Attendance point: staff clock in and out only within clockRadiusM metres of it. */
  clockLatitude: numeric('clock_latitude', { precision: 9, scale: 6, mode: 'number' }),
  clockLongitude: numeric('clock_longitude', { precision: 9, scale: 6, mode: 'number' }),
  clockRadiusM: integer('clock_radius_m').notNull().default(100),
  createdAt: createdAt(),
});

export const rooms = pgTable('rooms', {
  id: uuid('id').primaryKey().defaultRandom(),
  branchId: uuid('branch_id').notNull(),
  name: text('name').notNull(),
  status: text('status').$type<RoomStatus>().notNull().default('ready'),
  active: boolean('active').notNull().default(true),
  /** The doctor the room is named after («Болд эмчийн өрөө»); null uses the room name. */
  doctorId: uuid('doctor_id'),
  createdAt: createdAt(),
});

export const staff = pgTable('staff', {
  id: uuid('id').primaryKey().defaultRandom(),
  authUserId: uuid('auth_user_id'),
  email: text('email').notNull(),
  fullName: text('full_name').notNull().default(''),
  role: text('role').$type<StaffRole>().notNull(),
  branchId: uuid('branch_id'),
  photoPath: text('photo_path'),
  phone: text('phone'),
  qualifications: text('qualifications').notNull().default(''),
  experienceYears: integer('experience_years'),
  workHours: jsonb('work_hours')
    .$type<OpeningHours>()
    .notNull()
    .default(sql`'{}'::jsonb`),
  /** Doctor pay: whole percent of collected revenue, and ₮ per clocked hour. */
  commissionPercent: integer('commission_percent').notNull().default(0),
  hourlyRate: integer('hourly_rate').notNull().default(0),
  active: boolean('active').notNull().default(true),
  deactivatedAt: timestamp('deactivated_at', { withTimezone: true }),
  deactivatedBy: uuid('deactivated_by'),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const staffInvites = pgTable('staff_invites', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull(),
  role: text('role').$type<StaffRole>().notNull(),
  branchId: uuid('branch_id'),
  fullName: text('full_name').notNull().default(''),
  invitedBy: uuid('invited_by'),
  acceptedStaffId: uuid('accepted_staff_id'),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: createdAt(),
});

export const doctorSchedules = pgTable('doctor_schedules', {
  id: uuid('id').primaryKey().defaultRandom(),
  doctorId: uuid('doctor_id').notNull(),
  workDate: date('work_date').notNull(),
  isDayOff: boolean('is_day_off').notNull().default(false),
  startTime: time('start_time'),
  endTime: time('end_time'),
  note: text('note').notNull().default(''),
  createdAt: createdAt(),
});

export const settings = pgTable('settings', {
  id: boolean('id').primaryKey().default(true),
  clinicName: text('clinic_name').notNull().default(''),
  clinicPhone: text('clinic_phone').notNull().default(''),
  clinicAddress: text('clinic_address').notNull().default(''),
  clinicSiteUrl: text('clinic_site_url').notNull().default(''),
  clinicLogo: text('clinic_logo').notNull().default(''),
  freeHours: integer('free_hours').notNull().default(24),
  lockHours: integer('lock_hours').notNull().default(2),
  maxMoves: integer('max_moves').notNull().default(2),
  noShowLimit: integer('no_show_limit').notNull().default(3),
  noShowWindowDays: integer('no_show_window_days').notNull().default(90),
  reminderLeadMinutes: integer('reminder_lead_minutes').notNull().default(10),
  refundApprovalEnabled: boolean('refund_approval_enabled').notNull().default(false),
  refundApprovalThreshold: integer('refund_approval_threshold').notNull().default(0),
  facebookUrl: text('facebook_url').notNull().default(''),
  instagramUrl: text('instagram_url').notNull().default(''),
  openingHours: jsonb('opening_hours')
    .$type<OpeningHours>()
    .notNull()
    .default(sql`'{}'::jsonb`),
  qpayEnabled: boolean('qpay_enabled').notNull().default(false),
  smsEnabled: boolean('sms_enabled').notNull().default(false),
  smsTemplate: text('sms_template').notNull().default(DEFAULT_SMS_TEMPLATE),
  smsSendTime: text('sms_send_time').notNull().default('10:00'),
  smsPrice: integer('sms_price').notNull().default(0),
  pushEnabled: boolean('push_enabled').notNull().default(false),
  pushLeadMinutes: integer('push_lead_minutes').notNull().default(120),
  codeSignInEnabled: boolean('code_sign_in_enabled').notNull().default(false),
  dicomEnabled: boolean('dicom_enabled').notNull().default(false),
  googleReviewUrl: text('google_review_url').notNull().default(''),
  messengerUrl: text('messenger_url').notNull().default(''),
  latitude: numeric('latitude', { precision: 9, scale: 6, mode: 'number' }),
  longitude: numeric('longitude', { precision: 9, scale: 6, mode: 'number' }),
  englishEnabled: boolean('english_enabled').notNull().default(false),
  googleReviewsEnabled: boolean('google_reviews_enabled').notNull().default(false),
  clinicNameEn: text('clinic_name_en').notNull().default(''),
  clinicAddressEn: text('clinic_address_en').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid('updated_by'),
});

export const clinicHolidays = pgTable('clinic_holidays', {
  day: date('day').primaryKey(),
  name: text('name').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: createdAt(),
});

export const bookingRuleChanges = pgTable('booking_rule_changes', {
  id: uuid('id').primaryKey().defaultRandom(),
  effectiveFrom: date('effective_from').notNull(),
  freeHours: integer('free_hours').notNull(),
  lockHours: integer('lock_hours').notNull(),
  maxMoves: integer('max_moves').notNull(),
  noShowLimit: integer('no_show_limit').notNull(),
  noShowWindowDays: integer('no_show_window_days').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: createdAt(),
  appliedAt: timestamp('applied_at', { withTimezone: true }),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
});
