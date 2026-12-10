/**
 * Local development and tests only: applies the Supabase stubs, every migration
 * in name order and (optionally) seed.sql to a plain PostgreSQL 16 database.
 * On Supabase, paste the migration files into the SQL editor instead.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const root = path.resolve(import.meta.dirname, '..');

export async function applyMigrations(databaseUrl: string, options: { seed: boolean }): Promise<void> {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(readFileSync(path.join(root, 'supabase/test/supabase_stubs.sql'), 'utf8'));
    await client.query('create schema if not exists dev_meta');
    await client.query(
      'create table if not exists dev_meta.applied (name text primary key, at timestamptz default now())',
    );
    const dir = path.join(root, 'supabase/migrations');
    for (const name of readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort()) {
      const done = await client.query('select 1 from dev_meta.applied where name = $1', [name]);
      if (done.rowCount) continue;
      await client.query('begin');
      await client.query(readFileSync(path.join(dir, name), 'utf8'));
      await client.query('insert into dev_meta.applied (name) values ($1)', [name]);
      await client.query('commit');
      console.log(`applied ${name}`);
    }
    if (options.seed) {
      await client.query(readFileSync(path.join(root, 'supabase/seed.sql'), 'utf8'));
      console.log('applied seed.sql');
    }
  } finally {
    await client.end();
  }
}

/** Creates the database if it does not exist (needs access to the "postgres" database). */
export async function ensureDatabase(databaseUrl: string, recreate: boolean): Promise<void> {
  const url = new URL(databaseUrl);
  const name = url.pathname.slice(1);
  url.pathname = '/postgres';
  const admin = new pg.Client({ connectionString: url.toString() });
  await admin.connect();
  try {
    if (recreate) await admin.query(`drop database if exists "${name}" with (force)`);
    const exists = await admin.query('select 1 from pg_database where datname = $1', [name]);
    if (!exists.rowCount) await admin.query(`create database "${name}"`);
  } finally {
    await admin.end();
  }
}

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) {
  const url = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/dental_dev';
  if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
    console.error('Энэ скрипт зөвхөн орон нутгийн PostgreSQL-д зориулагдсан. Supabase-д SQL editor ашиглана уу.');
    process.exit(1);
  }
  const recreate = process.argv.includes('--reset');
  await ensureDatabase(url, recreate);
  await applyMigrations(url, { seed: process.argv.includes('--seed') });
}
