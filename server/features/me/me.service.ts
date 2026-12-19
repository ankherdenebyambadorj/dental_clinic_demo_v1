import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { invoices } from '../../db/schema';
import { listPatientAppointments } from '../appointments/appointments.repository';
import type { Principal } from '../auth/auth.types';
import { findPatient } from '../patients/patients.repository';
import { invoiceTotals } from '../payments/payments.repository';
import { invoiceBalance } from '../payments/money-rules';
import { appointmentActions } from '../patient-app/appointment-actions';
import { invoiceInstalments } from '../payments/instalments.service';
import { getSettingsAt } from '../settings/rule-changes.service';

/** What the signed-in user is. Patients never get internal notes. */
export async function describeMe(db: Db, p: Principal) {
  if (p.kind === 'staff') {
    const { id, email, fullName, role, branchId, photoPath, phone, qualifications, experienceYears, workHours } =
      p.staff;
    return {
      kind: 'staff' as const,
      staff: {
        ...{ id, email, fullName, role, branchId, photoPath, phone, qualifications, experienceYears, workHours },
        // Doctors' hours are set by the admin; everyone else is asked once, on first sign-in.
        needsWorkHours: role !== 'doctor' && Object.keys(workHours).length === 0,
      },
    };
  }
  if (p.kind === 'patient') {
    const { status, phone, fullName, patientId } = p.account;
    const patient = status === 'linked' && patientId ? await findPatient(db, patientId) : null;
    return {
      kind: 'patient' as const,
      status,
      account: { phone, fullName },
      patient: patient
        ? { id: patient.id, fullName: patient.fullName, phone: patient.phone, birthDate: patient.birthDate }
        : null,
    };
  }
  // `anonymous` only for a code-only device, so a Google user's answer stays as it was.
  return { kind: 'none' as const, email: p.identity.email, ...(p.identity.anonymous ? { anonymous: true } : {}) };
}

/** `actions` tells the app which buttons to show; the server re-checks every change. */
export async function myAppointments(db: Db, patientId: string, now: Date) {
  const rows = await listPatientAppointments(db, patientId);
  const rules = await getSettingsAt(db, now);
  return rows.map(({ appointment: a, branchName, doctorName, serviceName }) => ({
    id: a.id,
    startsAt: a.startsAt,
    endsAt: a.endsAt,
    status: a.status,
    branchName,
    doctorName,
    serviceName,
    moveCount: a.moveCount,
    lateCancel: a.lateCancel,
    changedByClinic: a.staffChangedAt !== null,
    cancelReason: a.cancelledBy === 'staff' ? a.cancelReason : null,
    actions: appointmentActions({ status: a.status, startsAt: a.startsAt, now, moveCount: a.moveCount, rules }),
  }));
}

export async function myInvoices(db: Db, patientId: string, now: Date = new Date()) {
  const rows = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.patientId, patientId), isNull(invoices.voidedAt)))
    .orderBy(desc(invoices.createdAt));
  return Promise.all(
    rows.map(async (i) => {
      const totals = await invoiceTotals(db, i.id);
      return {
        id: i.id,
        total: i.total,
        createdAt: i.createdAt,
        ...totals,
        balance: invoiceBalance({ total: i.total, ...totals }),
        nextPayment: (await invoiceInstalments(db, i.id, now))?.next ?? null,
      };
    }),
  );
}
