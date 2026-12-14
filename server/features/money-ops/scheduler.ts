import type { Db } from '../../db/client';
import type { Clock } from '../../lib/time';
import { ensureMonthlyReport } from './report.service';

const HOUR = 60 * 60 * 1000;

/** Checks a minute after start and then every hour that last month's report exists; it is made once, on the 1st or later. */
export function startMonthlyReports(db: Db, clock: Clock): void {
  const run = () =>
    ensureMonthlyReport(db, clock.now()).catch((err: unknown) =>
      console.error('[reports] monthly report failed', err instanceof Error ? err.name : 'unknown'),
    );
  setTimeout(() => void run(), 60_000).unref();
  setInterval(run, HOUR).unref();
}
