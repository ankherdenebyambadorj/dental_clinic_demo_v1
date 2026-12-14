import { and, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { appointments, patientAccounts, patients, pushLog, pushSubscriptions, smsLog } from '../../db/schema';
import type { SmsGateway } from '../../integrations/sms';
import type { PushGateway } from '../../integrations/webpush';
import { addMinutes, formatClinicDateTime, timeToMinutes, zonedParts, zonedToUtc } from '../../lib/time';
import { monthRange } from '../money-ops/month';
import { getSettings } from '../settings/settings.repository';
import { renderSms, smsSegments } from './sms-text';

export interface Gateways {
  sms?: SmsGateway | null;
  push?: PushGateway | null;
}

/** The given name: the last word of "Овог Нэр". */
export function givenName(fullName: string): string {
  const words = fullName.trim().split(/\s+/);
  return words[words.length - 1] ?? '';
}

function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * SMS reminder one day before: from the send time on, every confirmed appointment of
 * tomorrow gets one SMS. The log row is written first, so a reminder is never sent twice.
 */
export async function sendSmsReminders(db: Db, gateway: SmsGateway | null | undefined, now: Date): Promise<number> {
  const s = await getSettings(db);
  if (!s.smsEnabled || !gateway) return 0;
  const today = zonedParts(now);
  if (today.minutes < timeToMinutes(s.smsSendTime)) return 0;
  const tomorrow = nextDay(today.date);
  const due = await db
    .select({
      id: appointments.id,
      patientId: patients.id,
      startsAt: appointments.startsAt,
      fullName: patients.fullName,
      phone: patients.phone,
    })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .where(
      and(
        eq(appointments.status, 'confirmed'),
        gte(appointments.startsAt, zonedToUtc(tomorrow, 0)),
        lt(appointments.startsAt, zonedToUtc(nextDay(tomorrow), 0)),
        eq(patients.smsOptOut, false),
        sql`not exists (select 1 from sms_log l where l.appointment_id = ${appointments.id} and l.kind = 'reminder_1d')`,
      ),
    );
  let sent = 0;
  for (const a of due) {
    const [date, time] = formatClinicDateTime(a.startsAt).split(' ');
    const text = renderSms(s.smsTemplate, {
      firstName: givenName(a.fullName),
      date,
      time,
      clinic: s.clinicName,
      phone: s.clinicPhone ?? '',
    });
    const segments = smsSegments(text);
    const [row] = await db
      .insert(smsLog)
      .values({ appointmentId: a.id, patientId: a.patientId, segments, price: s.smsPrice, createdAt: now })
      .onConflictDoNothing()
      .returning({ id: smsLog.id });
    if (!row) continue;
    try {
      const { providerId } = await gateway.send(a.phone, text);
      await db.update(smsLog).set({ status: 'sent', providerId }).where(eq(smsLog.id, row.id));
      sent += 1;
    } catch {
      await db.update(smsLog).set({ status: 'failed' }).where(eq(smsLog.id, row.id));
      console.error('[sms] reminder failed', row.id);
    }
  }
  return sent;
}

/** Web push for confirmed appointments starting within the lead time; one per appointment. */
export async function sendPushReminders(db: Db, gateway: PushGateway | null | undefined, now: Date): Promise<number> {
  const s = await getSettings(db);
  if (!s.pushEnabled || !gateway) return 0;
  const due = await db
    .select({ id: appointments.id, patientId: appointments.patientId })
    .from(appointments)
    .where(
      and(
        eq(appointments.status, 'confirmed'),
        gte(appointments.startsAt, now),
        lt(appointments.startsAt, addMinutes(now, s.pushLeadMinutes)),
        sql`not exists (select 1 from push_log l where l.appointment_id = ${appointments.id} and l.kind = 'soon')`,
      ),
    );
  if (due.length === 0) return 0;
  const subs = await db
    .select({ id: pushSubscriptions.id, endpoint: pushSubscriptions.endpoint, patientId: patientAccounts.patientId })
    .from(pushSubscriptions)
    .innerJoin(patientAccounts, eq(patientAccounts.id, pushSubscriptions.patientAccountId))
    .where(
      and(
        isNull(pushSubscriptions.revokedAt),
        eq(patientAccounts.status, 'linked'),
        inArray(
          patientAccounts.patientId,
          due.map((a) => a.patientId),
        ),
      ),
    );
  let total = 0;
  for (const a of due) {
    const targets = subs.filter((x) => x.patientId === a.patientId);
    // Not claimed without a device, so a patient who turns notifications on later still gets it.
    if (targets.length === 0) continue;
    const [claimed] = await db
      .insert(pushLog)
      .values({ appointmentId: a.id, createdAt: now })
      .onConflictDoNothing()
      .returning({ id: pushLog.appointmentId });
    if (!claimed) continue;
    let sent = 0;
    for (const sub of targets) {
      const result = await gateway.send({ endpoint: sub.endpoint }).catch(() => ({ ok: false, gone: false }));
      if (result.ok) sent += 1;
      if (result.gone)
        await db.update(pushSubscriptions).set({ revokedAt: now }).where(eq(pushSubscriptions.id, sub.id));
    }
    await db.update(pushLog).set({ sent }).where(eq(pushLog.appointmentId, a.id));
    total += sent;
  }
  return total;
}

export async function runReminders(db: Db, gateways: Gateways, now: Date): Promise<{ sms: number; push: number }> {
  return {
    sms: await sendSmsReminders(db, gateways.sms, now),
    push: await sendPushReminders(db, gateways.push, now),
  };
}

/** SMS sent in a month and what they cost (price per part × parts, at the price when sent). */
export async function smsSummary(db: Db, month: string) {
  const { start, end } = monthRange(month);
  const [row] = await db
    .select({
      count: sql<number>`count(*)::int`,
      segments: sql<number>`coalesce(sum(${smsLog.segments}), 0)::int`,
      cost: sql<number>`coalesce(sum(${smsLog.segments} * ${smsLog.price}), 0)::int`,
    })
    .from(smsLog)
    .where(and(eq(smsLog.status, 'sent'), gte(smsLog.createdAt, start), lt(smsLog.createdAt, end)));
  return { month, ...row };
}
