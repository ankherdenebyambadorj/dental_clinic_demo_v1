/**
 * Playwright only: recreates the local e2e database with the migrations, the
 * fake seed and a few appointments around the current time, so every role has
 * something to click on the Нүүр screen. Never points at Supabase.
 */
import pg from 'pg';
import { applyMigrations, ensureDatabase } from '../../scripts/migrate-local';

const url = process.env.DATABASE_URL ?? '';
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
  console.error('E2E өгөгдлийн сан зөвхөн орон нутгийн PostgreSQL байна.');
  process.exit(1);
}

const BRANCH = '10000000-0000-4000-8000-000000000001';
const ROOM_101 = '20000000-0000-4000-8000-000000000001';
const ROOM_102 = '20000000-0000-4000-8000-000000000002';
const DOCTOR_1 = '30000000-0000-4000-8000-000000000001';
const DOCTOR_2 = '30000000-0000-4000-8000-000000000002';
const FILLING = '40000000-0000-4000-8000-000000000002';
const CHECKUP = '40000000-0000-4000-8000-000000000001';
const [P1, P2, P3] = ['1', '2', '3'].map((n) => `60000000-0000-4000-8000-00000000000${n}`);

// [id suffix, room, doctor, patient, service, start minutes from now, length, status]
const TODAY: [string, string, string, string, string, number, number, string][] = [
  ['1', ROOM_101, DOCTOR_1, P1, FILLING, -60, 45, 'arrived'],
  ['2', ROOM_102, DOCTOR_1, P2, CHECKUP, 8, 15, 'confirmed'],
  ['3', ROOM_102, DOCTOR_2, P3, CHECKUP, 60, 15, 'requested'],
  ['4', ROOM_101, DOCTOR_2, P2, CHECKUP, 120, 15, 'cancelled'],
];

await ensureDatabase(url, true);
await applyMigrations(url, { seed: true });
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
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
} finally {
  await client.end();
}
console.log('e2e database ready');
