import { inArray } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { patients, type CallResult } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { conflict } from '../../lib/errors';
import { addMinutes, clinicDayRange } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';
import * as repo from '../appointments/appointments.repository';
import { mustFind } from '../appointments/appointments.service';
import { patientsWithoutReminders } from '../patient-app/preferences.repository';
import { getSettings } from '../settings/settings.repository';
import { isCallDue, parseLeadMinutes, SNOOZE_MINUTES } from './call-reminders';

/** Rule 5 list plus the "call to inform" items created by staff changes. */
export async function listReminders(db: Db, now: Date, leadQuery: unknown) {
  const settings = await getSettings(db);
  const leadMinutes = parseLeadMinutes(leadQuery, settings.reminderLeadMinutes);
  const { start, end } = clinicDayRange(now);
  const candidates = await repo.listTodayReminderCandidates(db, start, end);
  // The patient switched reminder calls off in the app. Calls about staff changes still happen.
  const optedOut = await patientsWithoutReminders(db, [...new Set(candidates.map((a) => a.patientId))]);
  const calls = candidates.filter((a) => !optedOut.has(a.patientId) && isCallDue(a, now, leadMinutes));
  const inform = await repo.listInformNeeded(db);
  const ids = [...new Set([...calls, ...inform].map((a) => a.patientId))];
  const people = ids.length
    ? await db
        .select({ id: patients.id, fullName: patients.fullName, phone: patients.phone })
        .from(patients)
        .where(inArray(patients.id, ids))
    : [];
  const named = <T extends { patientId: string }>(a: T) => {
    const p = people.find((x) => x.id === a.patientId);
    return { ...a, patientName: p?.fullName ?? '', patientPhone: p?.phone ?? '' };
  };
  return { leadMinutes, calls: calls.map(named), inform: inform.map(named) };
}

type Mark = 'called' | 'snooze' | 'informed';

export async function mark(db: Db, now: Date, actor: StaffRow, id: string, what: Mark) {
  return db.transaction(async (tx) => {
    const appt = await mustFind(tx, id);
    if (what === 'informed' && !appt.informNeeded) {
      throw conflict('nothing_to_inform', 'Энэ цагт мэдэгдэх дуудлага байхгүй байна.');
    }
    const values =
      what === 'called'
        ? { calledAt: now }
        : what === 'snooze'
          ? { snoozedUntil: addMinutes(now, SNOOZE_MINUTES) }
          : { informNeeded: false };
    const updated = await repo.updateAppointment(tx, id, values);
    await writeAudit(tx, { kind: 'staff', id: actor.id }, `appointment.${what}`, 'appointment', id);
    return updated;
  });
}

export const PHONE_CANCEL_REASON = 'Утсаар цуцалсан';

/**
 * One tap after the reminder call. "coming" confirms, "no_answer" asks again in 5 minutes,
 * "cancel" cancels for the patient, who was just told on the phone, so no inform call follows.
 */
export async function recordCallResult(db: Db, now: Date, actor: StaffRow, id: string, result: CallResult) {
  return db.transaction(async (tx) => {
    const appt = await mustFind(tx, id);
    if (appt.status !== 'requested' && appt.status !== 'confirmed') {
      throw conflict('invalid_status', 'Энэ цаг ирсэн, дууссан эсвэл цуцлагдсан тул дуудлагын үр дүн тэмдэглэхгүй.');
    }
    const values =
      result === 'coming'
        ? { callResult: result, calledAt: now, status: 'confirmed' as const }
        : result === 'no_answer'
          ? { callResult: result, snoozedUntil: addMinutes(now, SNOOZE_MINUTES) }
          : {
              callResult: result,
              calledAt: now,
              status: 'cancelled' as const,
              cancelReason: PHONE_CANCEL_REASON,
              cancelledBy: 'patient' as const,
              cancelledAt: now,
            };
    const updated = await repo.updateAppointment(tx, id, values);
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'appointment.call_result', 'appointment', id, { result });
    return updated;
  });
}
