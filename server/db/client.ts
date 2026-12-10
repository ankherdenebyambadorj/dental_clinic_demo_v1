import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
/** Either the pool-backed database or an open transaction. */
export type Executor = Db | Tx;

export function createPool(databaseUrl: string): pg.Pool {
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(databaseUrl);
  return new pg.Pool({
    connectionString: databaseUrl,
    max: 5,
    // Supabase pooler requires TLS. Its certificate chain is not in Node's default store.
    ssl: local ? false : { rejectUnauthorized: false },
  });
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
