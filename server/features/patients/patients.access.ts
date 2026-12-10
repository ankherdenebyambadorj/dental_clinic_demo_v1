import type { Executor } from '../../db/client';
import { forbidden, notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';
import { doctorHasPatient } from '../appointments/appointments.repository';
import { findPatient } from './patients.repository';

/** Doctors only reach patients they have an appointment with. */
export async function assertCanSeePatient(db: Executor, actor: StaffRow, patientId: string) {
  const patient = await findPatient(db, patientId);
  if (!patient) throw notFound('Үйлчлүүлэгч олдсонгүй.');
  if (actor.role === 'doctor' && !(await doctorHasPatient(db, actor.id, patientId))) {
    throw forbidden('not_your_patient', 'Энэ үйлчлүүлэгч таны хуваарьт байхгүй.');
  }
  return patient;
}
