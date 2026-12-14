import { and, eq, gte, lt } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { appointments } from '../../db/schema';
import { zonedToUtc } from '../../lib/time';

/** "  өвдсөн " and "Өвдсөн" are one reason: trimmed, single spaces, case ignored. */
export function reasonKey(reason: string): string {
  return reason.trim().replace(/\s+/g, ' ').toLocaleLowerCase('mn');
}

/** How a reason is shown: trimmed, first letter capital. */
function reasonLabel(reason: string): string {
  const clean = reason.trim().replace(/\s+/g, ' ');
  return clean.charAt(0).toLocaleUpperCase('mn') + clean.slice(1);
}

/** First and last instant of a clinic-local month "YYYY-MM". */
export function monthRange(month: string): { start: Date; end: Date } {
  const [y, m] = month.split('-').map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return { start: zonedToUtc(`${month}-01`, 0), end: zonedToUtc(`${next}-01`, 0) };
}

/** Cancelled appointments of one month (by their planned start), grouped by reason. */
export async function cancellationSummary(db: Db, month: string) {
  const { start, end } = monthRange(month);
  const rows = await db
    .select({
      reason: appointments.cancelReason,
      by: appointments.cancelledBy,
      late: appointments.lateCancel,
      noShow: appointments.noShow,
    })
    .from(appointments)
    .where(
      and(eq(appointments.status, 'cancelled'), gte(appointments.startsAt, start), lt(appointments.startsAt, end)),
    );

  const reasons = new Map<string, { reason: string; count: number }>();
  for (const r of rows) {
    const text = r.reason?.trim() ? r.reason : 'Шалтгаангүй';
    const key = reasonKey(text);
    const entry = reasons.get(key) ?? { reason: reasonLabel(text), count: 0 };
    entry.count += 1;
    reasons.set(key, entry);
  }
  return {
    month,
    total: rows.length,
    lateCancels: rows.filter((r) => r.late).length,
    noShows: rows.filter((r) => r.noShow).length,
    byWho: {
      patient: rows.filter((r) => r.by === 'patient').length,
      staff: rows.filter((r) => r.by === 'staff').length,
    },
    reasons: [...reasons.values()].sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason, 'mn')),
  };
}
