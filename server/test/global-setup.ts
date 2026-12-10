import { applyMigrations, ensureDatabase } from '../../scripts/migrate-local';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/dental_test';

/** Recreates the test database once per run and applies every migration. */
export default async function setup(): Promise<void> {
  await ensureDatabase(TEST_DATABASE_URL, true);
  await applyMigrations(TEST_DATABASE_URL, { seed: false });
}
