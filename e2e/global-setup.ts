import pg from 'pg';
import { applyMigrations, ensureDatabase } from '../scripts/migrate-local';

export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/dental_e2e';
/** A fake reception phone that differs from the demo number in seed.sql. */
export const SETTINGS_PHONE = '70119988';

/** Fresh local database with the fake seed, then a clinic phone set as an admin would. */
export default async function setup(): Promise<void> {
  await ensureDatabase(E2E_DATABASE_URL, true);
  await applyMigrations(E2E_DATABASE_URL, { seed: true });
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query('update public.settings set clinic_phone = $1 where id', [SETTINGS_PHONE]);
  } finally {
    await client.end();
  }
}
