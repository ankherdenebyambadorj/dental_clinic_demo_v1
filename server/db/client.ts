import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { logEvent } from '../lib/log';
import * as schema from './schema';

function errName(err: Error): string {
  const code = (err as { code?: unknown }).code;
  return typeof code === 'string' ? `${err.name} ${code}` : err.name;
}

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
/** Either the pool-backed database or an open transaction. */
export type Executor = Db | Tx;

export function createPool(databaseUrl: string): pg.Pool {
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(databaseUrl);
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: 5,
    // Never wait forever for a connection: the request fails with a JSON error instead.
    connectionTimeoutMillis: 10_000,
    // Supabase pooler requires TLS. Its certificate chain is not in Node's default store.
    ssl: local ? false : { rejectUnauthorized: false },
  });
  // An idle connection closed by the pooler emits "error". Unhandled, it would stop the process.
  pool.on('error', (err) => logEvent('db', 'idle_client_error', { reason: errName(err) }));
  return pool;
}

export function createDb(pool: pg.Pool): Db {
  return drizzle(pool, { schema });
}

/** Postgres error fields, unwrapping Drizzle's query error wrapper. */
export function pgErrorInfo(err: unknown): { code?: string; constraint?: string } {
  let current: unknown = err;
  for (let depth = 0; depth < 3 && current && typeof current === 'object'; depth++) {
    const e = current as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (typeof e.code === 'string' && /^[0-9A-Z]{5}$/.test(e.code)) {
      return { code: e.code, constraint: typeof e.constraint === 'string' ? e.constraint : undefined };
    }
    current = e.cause;
  }
  return {};
}
