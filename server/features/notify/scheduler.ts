import type { Db } from '../../db/client';
import type { Clock } from '../../lib/time';
import { runReminders, type Gateways } from './notify.service';

const FIVE_MINUTES = 5 * 60 * 1000;

/** Sends due SMS and push reminders every 5 minutes (first run a minute after start). */
export function startReminders(db: Db, gateways: Gateways, clock: Clock): void {
  let busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    try {
      await runReminders(db, gateways, clock.now());
    } catch (err) {
      console.error('[reminders] run failed', err instanceof Error ? err.name : 'unknown');
    } finally {
      busy = false;
    }
  };
  setTimeout(() => void run(), 60_000).unref();
  setInterval(() => void run(), FIVE_MINUTES).unref();
}
