import { and, asc, desc, eq, ilike, inArray, isNull, or } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { appointments, patients, toothRecords } from '../../db/schema';

export type PatientRow = typeof patients.$inferSelect;

export async function findPatient(db: Executor, id: string) {
  const [row] = await db.select().from(patients).where(eq(patients.id, id));
  return row ?? null;
}

export async function searchPatients(db: Executor, q: string, doctorId?: string) {
  const text = q ? or(ilike(patients.fullName, `%${q}%`), ilike(patients.phone, `%${q}%`)) : undefined;
  const own = doctorId
    ? inArray(
        patients.id,
        db.select({ id: appointments.patientId }).from(appointments).where(eq(appointments.doctorId, doctorId)),
      )
    : undefined;
  return db
    .select({ id: patients.id, fullName: patients.fullName, phone: patients.phone, birthDate: patients.birthDate })
    .from(patients)
    .where(and(text, own))
    .orderBy(asc(patients.fullName))
    .limit(50);
}

export async function insertPatient(db: Executor, values: typeof patients.$inferInsert) {
  const [row] = await db.insert(patients).values(values).returning();
  return row;
}

export async function findPatientsByPhone(db: Executor, phone: string) {
  return db
    .select({ id: patients.id, fullName: patients.fullName, phone: patients.phone })
    .from(patients)
    .where(eq(patients.phone, phone));
}

export async function listTeeth(db: Executor, patientId: string) {
  return db
    .select()
    .from(toothRecords)
    .where(and(eq(toothRecords.patientId, patientId), isNull(toothRecords.voidedAt)))
    .orderBy(asc(toothRecords.tooth), desc(toothRecords.createdAt));
}

export async function insertTooth(db: Executor, values: typeof toothRecords.$inferInsert) {
  const [row] = await db.insert(toothRecords).values(values).returning();
  return row;
}
