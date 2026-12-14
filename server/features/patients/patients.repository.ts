import { and, asc, desc, eq, gte, ilike, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { appointments, invoices, patients, payments, refunds, toothRecords } from '../../db/schema';

export type PatientRow = typeof patients.$inferSelect;
export type PatientFilter = 'all' | 'today' | 'balance';

export async function findPatient(db: Executor, id: string) {
  const [row] = await db.select().from(patients).where(eq(patients.id, id));
  return row ?? null;
}

/** Sum of unpaid amounts of the patient's open invoices, in whole tugriks. */
const balanceSql = sql<number>`coalesce((
  select sum(greatest(i.total
    - coalesce((select sum(p.amount) from ${payments} p where p.invoice_id = i.id and p.voided_at is null), 0)
    + coalesce((select sum(r.amount) from ${refunds} r where r.invoice_id = i.id), 0), 0))
  from ${invoices} i where i.patient_id = "patients"."id" and i.voided_at is null
), 0)::int`;

export async function searchPatients(
  db: Executor,
  q: string,
  opts: { doctorId?: string; filter?: PatientFilter; day?: { start: Date; end: Date } } = {},
) {
  const text = q ? or(ilike(patients.fullName, `%${q}%`), ilike(patients.phone, `%${q}%`)) : undefined;
  const own = opts.doctorId
    ? inArray(
        patients.id,
        db.select({ id: appointments.patientId }).from(appointments).where(eq(appointments.doctorId, opts.doctorId)),
      )
    : undefined;
  const today =
    opts.filter === 'today' && opts.day
      ? inArray(
          patients.id,
          db
            .select({ id: appointments.patientId })
            .from(appointments)
            .where(
              and(
                gte(appointments.startsAt, opts.day.start),
                lt(appointments.startsAt, opts.day.end),
                ne(appointments.status, 'cancelled'),
              ),
            ),
        )
      : undefined;
  const owing = opts.filter === 'balance' ? sql`${balanceSql} > 0` : undefined;
  return db
    .select({
      id: patients.id,
      fullName: patients.fullName,
      phone: patients.phone,
      birthDate: patients.birthDate,
      allergy: patients.allergy,
      balance: balanceSql,
    })
    .from(patients)
    .where(and(text, own, today, owing))
    .orderBy(asc(patients.fullName))
    .limit(100);
}

export async function insertPatient(db: Executor, values: typeof patients.$inferInsert) {
  const [row] = await db.insert(patients).values(values).returning();
  return row;
}

export async function updatePatient(db: Executor, id: string, values: Partial<typeof patients.$inferInsert>) {
  const [row] = await db
    .update(patients)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(patients.id, id))
    .returning();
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

/** Patients with the same normalized name, or a phone from `phones` (see duplicates.ts). */
export async function findSimilarPatients(db: Executor, normalizedName: string, phones: string[]) {
  if (!normalizedName && !phones.length) return [];
  return db
    .select({ id: patients.id, fullName: patients.fullName, phone: patients.phone })
    .from(patients)
    .where(
      or(
        normalizedName
          ? sql`lower(regexp_replace(btrim(${patients.fullName}), '\\s+', ' ', 'g')) = ${normalizedName}`
          : undefined,
        phones.length ? inArray(patients.phone, phones) : undefined,
      ),
    )
    .limit(5);
}

/** The doctor and service of the patient's most recent appointment that was not cancelled. */
export async function findLastBooking(db: Executor, patientId: string) {
  const [row] = await db
    .select({ doctorId: appointments.doctorId, serviceId: appointments.serviceId })
    .from(appointments)
    .where(and(eq(appointments.patientId, patientId), ne(appointments.status, 'cancelled')))
    .orderBy(desc(appointments.startsAt))
    .limit(1);
  return row ?? null;
}
