import type { Db } from '../../db/client';
import type { Clock } from '../../lib/time';
import { ensureMonthlyReport } from './report.service';

const HOUR = 60 * 60 * 1000;

/** Checks every hour (and at start) that last month's report exists; it is made once, on the 1st or later. */
export function startMonthlyReports(db: Db, clock: Clock): void {
  const run = () =>
    ensureMonthlyReport(db, clock.now()).catch((err: unknown) =>
      console.error('[reports] monthly report failed', err instanceof Error ? err.name : 'unknown'),
    );
  void run();
  setInterval(run, HOUR).unref();
}
