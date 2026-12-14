import { alias } from 'drizzle-orm/pg-core';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { appointments, files, patients, staff, staffNotes } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { badRequest, forbidden, notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';
import { assertCanSeePatient } from '../patients/patients.access';

const fromStaff = alias(staff, 'from_staff');
const toStaff = alias(staff, 'to_staff');

const noteColumns = {
  id: staffNotes.id,
  patientId: staffNotes.patientId,
  appointmentId: staffNotes.appointmentId,
  fileId: staffNotes.fileId,
  body: staffNotes.body,
  createdAt: staffNotes.createdAt,
  readAt: staffNotes.readAt,
  fromName: fromStaff.fullName,
  toName: toStaff.fullName,
  toStaffId: staffNotes.toStaffId,
};

export async function createNote(
  db: Db,
  actor: StaffRow,
  patientId: string,
  input: { toStaffId: string; body: string; appointmentId?: string | null; fileId?: string | null },
) {
  await assertCanSeePatient(db, actor, patientId);
  const [to] = await db
    .select({ id: staff.id })
    .from(staff)
    .where(and(eq(staff.id, input.toStaffId), eq(staff.active, true)));
  if (!to) throw badRequest('invalid_staff', 'Ажилтан олдсонгүй. Хэнд илгээхээ дахин сонгоно уу.');
  if (input.appointmentId) {
    const [a] = await db
      .select({ patientId: appointments.patientId })
      .from(appointments)
      .where(eq(appointments.id, input.appointmentId));
    if (a?.patientId !== patientId) throw badRequest('invalid_appointment', 'Энэ өвчтөний цагийг сонгоно уу.');
  }
  if (input.fileId) {
    const [f] = await db
      .select({ patientId: files.patientId })
      .from(files)
      .where(and(eq(files.id, input.fileId), isNull(files.voidedAt)));
    if (f?.patientId !== patientId) throw badRequest('invalid_file', 'Энэ өвчтөний файлыг сонгоно уу.');
  }
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(staffNotes)
      .values({
        patientId,
        toStaffId: input.toStaffId,
        body: input.body,
        appointmentId: input.appointmentId ?? null,
        fileId: input.fileId ?? null,
        createdBy: actor.id,
      })
      .returning();
    // Ids only: the note text can hold medical details.
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'staff_note.create', 'staff_note', row.id, {
      patientId,
      toStaffId: input.toStaffId,
    });
    return row;
  });
}

export async function patientNotes(db: Db, actor: StaffRow, patientId: string) {
  await assertCanSeePatient(db, actor, patientId);
  return db
    .select(noteColumns)
    .from(staffNotes)
    .innerJoin(fromStaff, eq(fromStaff.id, staffNotes.createdBy))
    .innerJoin(toStaff, eq(toStaff.id, staffNotes.toStaffId))
    .where(eq(staffNotes.patientId, patientId))
    .orderBy(desc(staffNotes.createdAt));
}

/** Notes addressed to me: unread first, then the newest read ones (last 30 days). */
export async function inbox(db: Db, actor: StaffRow) {
  return db
    .select({ ...noteColumns, patientName: patients.fullName })
    .from(staffNotes)
    .innerJoin(fromStaff, eq(fromStaff.id, staffNotes.createdBy))
    .innerJoin(toStaff, eq(toStaff.id, staffNotes.toStaffId))
    .innerJoin(patients, eq(patients.id, staffNotes.patientId))
    .where(
      and(
        eq(staffNotes.toStaffId, actor.id),
        sql`(${staffNotes.readAt} is null or ${staffNotes.createdAt} > now() - interval '30 days')`,
      ),
    )
    .orderBy(sql`${staffNotes.readAt} is not null`, asc(staffNotes.readAt), desc(staffNotes.createdAt))
    .limit(50);
}

export async function markNoteRead(db: Db, actor: StaffRow, id: string, now: Date) {
  const [row] = await db.select().from(staffNotes).where(eq(staffNotes.id, id));
  if (!row) throw notFound('Тэмдэглэл олдсонгүй.');
  if (row.toStaffId !== actor.id) throw forbidden('not_addressee', 'Зөвхөн хаягласан ажилтан уншсан гэж тэмдэглэнэ.');
  if (row.readAt) return row;
  const [saved] = await db.update(staffNotes).set({ readAt: now }).where(eq(staffNotes.id, id)).returning();
  return saved;
}
