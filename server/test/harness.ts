import { sql } from 'drizzle-orm';
import type pg from 'pg';
import request from 'supertest';
import { createApp, type AppDeps } from '../app';
import { FakeAuthVerifier, type VerifiedIdentity } from '../auth/verifier';
import { createDb, createPool, type Db } from '../db/client';
import { FakeSessionRevoker } from '../auth/sessions';
import { FakeFileStorage } from '../storage/storage';
import { zonedToUtc } from '../lib/time';
import { TEST_DATABASE_URL } from './global-setup';

/** Monday 2026-12-14 08:00 in Ulaanbaatar. */
export const MONDAY_8AM = zonedToUtc('2026-12-14', 8 * 60);

/** A clinic-local time on a given date, as an ISO string. */
export function localIso(date: string, hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return zonedToUtc(date, h * 60 + m).toISOString();
}

export interface TestContext {
  pool: pg.Pool;
  db: Db;
  verifier: FakeAuthVerifier;
  storage: FakeFileStorage;
  sessions: FakeSessionRevoker;
  clock: { current: Date; now(): Date };
  deps: AppDeps;
  api: ReturnType<typeof request>;
  /** Supertest request builder with "Authorization: Bearer <token>". */
  as(token: string): {
    get(url: string): request.Test;
    post(url: string): request.Test;
    patch(url: string): request.Test;
    put(url: string): request.Test;
    delete(url: string): request.Test;
  };
  signIn(token: string, identity: VerifiedIdentity): void;
  close(): Promise<void>;
}

export const ADMIN_EMAIL = 'owner@example.com';

export function createTestContext(overrides: Partial<AppDeps> = {}): TestContext {
  const pool = createPool(TEST_DATABASE_URL);
  const db = createDb(pool);
  const verifier = new FakeAuthVerifier();
  const storage = new FakeFileStorage();
  const sessions = new FakeSessionRevoker();
  const clock = {
    current: MONDAY_8AM,
    now() {
      return this.current;
    },
  };
  const deps: AppDeps = {
    db,
    verifier,
    storage,
    sessions,
    clock,
    adminEmail: ADMIN_EMAIL,
    publicAuth: { mode: 'dev' },
    bookingLimits: { perIp: 10, perPhone: 5, windowMinutes: 60 },
    ...overrides,
  };
  const app = createApp(deps);
  const api = request(app);
  const withToken = (method: 'get' | 'post' | 'patch' | 'put' | 'delete', token: string, url: string) =>
    api[method](url).set('Authorization', `Bearer ${token}`);
  return {
    pool,
    db,
    verifier,
    storage,
    sessions,
    clock,
    deps,
    api,
    as: (token) => ({
      get: (url) => withToken('get', token, url),
      post: (url) => withToken('post', token, url),
      patch: (url) => withToken('patch', token, url),
      put: (url) => withToken('put', token, url),
      delete: (url) => withToken('delete', token, url),
    }),
    signIn: (token, identity) => verifier.add(token, identity),
    close: () => pool.end(),
  };
}

const TABLES = [
  'posts',
  'promotions',
  'faqs',
  'visit_ratings',
  'family_links',
  'prescriptions',
  'doctor_note_templates',
  'push_log',
  'push_subscriptions',
  'sms_log',
  'qpay_charges',
  'cash_closings',
  'pay_runs',
  'monthly_reports',
  'tv_links',
  'time_entries',
  'staff_requests',
  'staff_notes',
  'announcement_reads',
  'announcements',
  'site_results',
  'patient_photo_consents',
  'site_images',
  'patient_link_codes',
  'instalments',
  'instalment_plans',
  'transfer_requests',
  'free_gap_offers',
  'upload_links',
  'booking_rule_changes',
  'clinic_holidays',
  'refund_requests',
  'service_bundle_items',
  'service_bundles',
  'service_price_history',
  'audit_log',
  'file_access_log',
  'files',
  'refunds',
  'payments',
  'invoices',
  'treatment_steps',
  'treatment_plans',
  'tooth_records',
  'visits',
  'appointments',
  'services',
  'patient_accounts',
  'patients',
  'doctor_schedules',
  'staff_invites',
  'staff',
  'rooms',
  'branches',
  'rate_limit_hits',
  'settings',
];

export async function resetDb(db: Db): Promise<void> {
  await db.execute(sql.raw(`truncate ${TABLES.map((t) => `public.${t}`).join(', ')} restart identity cascade`));
  await db.execute(
    sql`insert into public.settings (id, clinic_name, clinic_phone) values (true, 'Туршилтын эмнэлэг', '77001122')`,
  );
}
