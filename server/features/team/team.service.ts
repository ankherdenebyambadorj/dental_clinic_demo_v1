import type { SessionRevoker } from '../../auth/sessions';
import { and, asc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { appointments, doctorSchedules, staff, staffInvites, type OpeningHours, type StaffRole } from '../../db/schema';
import { writeAudit, type Actor } from '../../lib/audit';
import { badRequest, conflict, notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';
import { findStaffByEmail } from '../auth/auth.repository';

const actorOf = (s: StaffRow): Actor => ({ kind: 'staff', id: s.id });

export async function listTeam(db: Db) {
  const members = await db.select().from(staff).orderBy(asc(staff.role), asc(staff.fullName));
  const invites = await db
    .select()
    .from(staffInvites)
    .where(and(isNull(staffInvites.acceptedAt), isNull(staffInvites.revokedAt)))
    .orderBy(asc(staffInvites.createdAt));
  return { staff: members, invites };
}

/** An invite is only a record of a Google email, role and branch. No email is sent. */
export async function createInvite(
  db: Db,
  actor: StaffRow,
  input: { email: string; role: StaffRole; branchId?: string | null; fullName?: string },
) {
  return db.transaction(async (tx) => {
    if (await findStaffByEmail(tx, input.email)) {
      throw conflict('already_staff', 'Энэ и-мэйл аль хэдийн ажилтан байна.');
    }
    const [open] = await tx
      .select()
      .from(staffInvites)
      .where(and(eq(staffInvites.email, input.email), isNull(staffInvites.acceptedAt), isNull(staffInvites.revokedAt)));
    if (open) throw conflict('already_invited', 'Энэ и-мэйлд урилга аль хэдийн байна.');
    const [invite] = await tx
      .insert(staffInvites)
      .values({
        email: input.email,
        role: input.role,
        branchId: input.branchId ?? null,
        fullName: input.fullName ?? '',
        invitedBy: actor.id,
      })
      .returning();
    await writeAudit(tx, actorOf(actor), 'invite.create', 'staff_invite', invite.id, { role: invite.role });
    return invite;
  });
}

export async function revokeInvite(db: Db, now: Date, actor: StaffRow, id: string) {
  return db.transaction(async (tx) => {
    const [invite] = await tx
      .update(staffInvites)
      .set({ revokedAt: now })
      .where(and(eq(staffInvites.id, id), isNull(staffInvites.acceptedAt), isNull(staffInvites.revokedAt)))
      .returning();
    if (!invite) throw notFound('Нээлттэй урилга олдсонгүй.');
    await writeAudit(tx, actorOf(actor), 'invite.revoke', 'staff_invite', id);
    return invite;
  });
}

export async function updateStaff(
  db: Db,
  actor: StaffRow,
  id: string,
  input: { active?: boolean; role?: StaffRole; branchId?: string | null; fullName?: string; phone?: string | null },
) {
  if (id === actor.id && (input.active === false || (input.role && input.role !== 'admin'))) {
    throw badRequest('self_change', 'Өөрийн эрхийг хасах боломжгүй. Өөр админаар хийлгэнэ үү.');
  }
  return db.transaction(async (tx) => {
    const now = new Date();
    const activeChange =
      input.active === undefined
        ? {}
        : input.active
          ? { deactivatedAt: null, deactivatedBy: null }
          : { deactivatedAt: now, deactivatedBy: actor.id };
    const [row] = await tx
      .update(staff)
      .set({ ...input, ...activeChange, updatedAt: now })
      .where(eq(staff.id, id))
      .returning();
    if (!row) throw notFound('Ажилтан олдсонгүй.');
    await writeAudit(tx, actorOf(actor), 'staff.update', 'staff', id, {
      active: input.active,
      role: input.role,
      branchId: input.branchId,
    });
    return row;
  });
}

/** A day off or special hours for one doctor and date. */
export async function setDoctorDay(
  db: Db,
  actor: StaffRow,
  doctorId: string,
  workDate: string,
  input: { isDayOff: boolean; startTime?: string | null; endTime?: string | null; note?: string },
) {
  if (!input.isDayOff && !(input.startTime && input.endTime && input.endTime > input.startTime)) {
    throw badRequest('invalid_hours', 'Ажлын эхлэх, дуусах цагаа зөв оруулна уу.');
  }
  return db.transaction(async (tx) => {
    const [doctor] = await tx
      .select()
      .from(staff)
      .where(and(eq(staff.id, doctorId), eq(staff.role, 'doctor')));
    if (!doctor) throw notFound('Эмч олдсонгүй.');
    const values = {
      doctorId,
      workDate,
      isDayOff: input.isDayOff,
      startTime: input.isDayOff ? null : (input.startTime ?? null),
      endTime: input.isDayOff ? null : (input.endTime ?? null),
      note: input.note ?? '',
    };
    const [row] = await tx
      .insert(doctorSchedules)
      .values(values)
      .onConflictDoUpdate({ target: [doctorSchedules.doctorId, doctorSchedules.workDate], set: values })
      .returning();
    await writeAudit(tx, actorOf(actor), 'doctor_schedule.set', 'doctor_schedule', row.id, {
      doctorId,
      workDate,
      isDayOff: input.isDayOff,
    });
    return row;
  });
}

async function mustFindDoctor(db: Db, doctorId: string) {
  const [doctor] = await db
    .select()
    .from(staff)
    .where(and(eq(staff.id, doctorId), eq(staff.role, 'doctor')));
  if (!doctor) throw notFound('Эмч олдсонгүй.');
  return doctor;
}

/** Weekly working days and hours. An empty object means the branch hours apply. */
export async function setDoctorHours(db: Db, actor: StaffRow, doctorId: string, workHours: OpeningHours) {
  await mustFindDoctor(db, doctorId);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(staff)
      .set({ workHours, updatedAt: new Date() })
      .where(eq(staff.id, doctorId))
      .returning();
    await writeAudit(tx, actorOf(actor), 'doctor_hours.set', 'staff', doctorId, { days: Object.keys(workHours) });
    return row.workHours;
  });
}

/** Weekly hours plus the day-off and special-hours rows from `fromDate` on. */
export async function doctorSchedule(db: Db, doctorId: string, fromDate: string) {
  const doctor = await mustFindDoctor(db, doctorId);
  const days = await db
    .select()
    .from(doctorSchedules)
    .where(and(eq(doctorSchedules.doctorId, doctorId), gte(doctorSchedules.workDate, fromDate)))
    .orderBy(asc(doctorSchedules.workDate));
  return { workHours: doctor.workHours, days };
}

/**
 * "Ажлаас гарсан": access ends at once. Every API request looks the staff row up again,
 * so the next request with any token they still hold is refused. Records stay.
 * Returns how many of their appointments are still ahead, for reception to move.
 */
export async function deactivateStaff(db: Db, now: Date, actor: StaffRow, id: string) {
  if (id === actor.id) {
    throw badRequest('self_change', 'Өөрийн эрхийг хасах боломжгүй. Өөр админаар хийлгэнэ үү.');
  }
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(staff)
      .set({ active: false, deactivatedAt: now, deactivatedBy: actor.id, updatedAt: now })
      .where(eq(staff.id, id))
      .returning();
    if (!row) throw notFound('Ажилтан олдсонгүй.');
    const [ahead] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(
        and(
          eq(appointments.doctorId, id),
          gte(appointments.startsAt, now),
          inArray(appointments.status, ['requested', 'confirmed']),
        ),
      );
    await writeAudit(tx, actorOf(actor), 'staff.deactivate', 'staff', id, { futureAppointments: ahead.n });
    return { staff: row, futureAppointments: ahead.n };
  });
}

/**
 * Ends (or restores) the person's sign-in sessions at the auth provider after their row changed.
 * The database change has already happened and is what the server enforces, so a provider
 * failure does not undo it: the caller reports `sessionsRevoked: false` instead.
 */
export async function syncSessions(revoker: SessionRevoker, row: StaffRow, active: boolean): Promise<boolean> {
  if (!row.authUserId) return true;
  try {
    await (active ? revoker.restore(row.authUserId) : revoker.revoke(row.authUserId));
    return true;
  } catch (err) {
    // Staff id only: never names, emails or phones in logs.
    console.warn(
      `session ${active ? 'restore' : 'revoke'} failed for staff ${row.id}: ${err instanceof Error ? err.message : 'unknown'}`,
    );
    return false;
  }
}
