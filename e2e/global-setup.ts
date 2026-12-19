import pg from 'pg';
import { applyMigrations, ensureDatabase } from '../scripts/migrate-local';

export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/dental_e2e';
/** A fake reception phone that differs from the demo number in seed.sql. */
export const SETTINGS_PHONE = '70119988';

// Appointments around the current time, so every staff role has something to click on Нүүр.
const BRANCH = '10000000-0000-4000-8000-000000000001';
const ROOM_101 = '20000000-0000-4000-8000-000000000001';
const ROOM_102 = '20000000-0000-4000-8000-000000000002';
const DOCTOR_1 = '30000000-0000-4000-8000-000000000001';
const DOCTOR_2 = '30000000-0000-4000-8000-000000000002';
const DOCTOR_3 = '30000000-0000-4000-8000-000000000003';
/** Fake attendance point (not a real address) used by the clock tests. */
export const CLINIC_POINT = { latitude: 47.9, longitude: 106.9 };
const FILLING = '40000000-0000-4000-8000-000000000002';
const CHECKUP = '40000000-0000-4000-8000-000000000001';
const [P1, P2, P3] = ['1', '2', '3'].map((n) => `60000000-0000-4000-8000-00000000000${n}`);

// [id suffix, room, doctor, patient, service, start minutes from now, length, status]
const TODAY: [string, string, string, string, string, number, number, string][] = [
  ['1', ROOM_101, DOCTOR_1, P1, FILLING, -60, 45, 'arrived'],
  ['2', ROOM_102, DOCTOR_1, P2, CHECKUP, 8, 15, 'confirmed'],
  ['3', ROOM_102, DOCTOR_2, P3, CHECKUP, 60, 15, 'confirmed'],
  ['4', ROOM_101, DOCTOR_2, P2, CHECKUP, 120, 15, 'cancelled'],
];

/** Fresh local database with the fake seed, a clinic phone set as an admin would, and today's appointments. */
export default async function setup(): Promise<void> {
  await ensureDatabase(E2E_DATABASE_URL, true);
  await applyMigrations(E2E_DATABASE_URL, { seed: true });
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query('update public.settings set clinic_phone = $1 where id', [SETTINGS_PHONE]);
    // A fake attendance point for the main branch (radius 100 m), as an admin would set it.
    await client.query('update public.branches set clock_latitude = $1, clock_longitude = $2 where id = $3', [
      CLINIC_POINT.latitude,
      CLINIC_POINT.longitude,
      BRANCH,
    ]);
    // A shift left open yesterday: closed automatically and flagged, for the admin to correct.
    await client.query(
      `insert into public.time_entries (staff_id, clock_in, branch_id, in_accuracy_m)
       values ($1, date_trunc('day', now() at time zone 'Asia/Ulaanbaatar') at time zone 'Asia/Ulaanbaatar'
                   - interval '1 day' + interval '9 hours', $2, 30)`,
      [DOCTOR_3, BRANCH],
    );
    for (const [n, room, doctor, patient, service, start, length, status] of TODAY) {
      await client.query(
        `insert into public.appointments
           (id, branch_id, room_id, doctor_id, patient_id, service_id, starts_at, ends_at, status, source, cancel_reason)
         values ($1, $2, $3, $4, $5, $6,
                 date_trunc('minute', now()) + make_interval(mins => $7::int),
                 date_trunc('minute', now()) + make_interval(mins => $7::int + $8::int),
                 $9, 'staff', case when $9 = 'cancelled' then 'Туршилт' end)`,
        [`71000000-0000-4000-8000-00000000000${n}`, BRANCH, room, doctor, patient, service, start, length, status],
      );
    }
    // An online booking of a patient with repeated no-shows: confirmed at once, flagged ⚠️ for reception.
    await client.query(
      `update public.appointments set source = 'online', needs_review = true
        where id = '71000000-0000-4000-8000-000000000003'`,
    );
  } finally {
    await client.end();
  }
}
