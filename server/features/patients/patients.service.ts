import type { Db } from '../../db/client';
import { writeAudit } from '../../lib/audit';
import type { StaffRow } from '../auth/auth.types';
import { assertCanSeePatient } from './patients.access';
import * as repo from './patients.repository';

export function search(db: Db, actor: StaffRow, q: string) {
  return repo.searchPatients(db, q, actor.role === 'doctor' ? actor.id : undefined);
}

export async function create(
  db: Db,
  actor: StaffRow,
  input: { fullName: string; phone: string; birthDate?: string | null },
) {
  return db.transaction(async (tx) => {
    const patient = await repo.insertPatient(tx, { ...input, birthDate: input.birthDate ?? null });
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'patient.create', 'patient', patient.id);
    return patient;
  });
}

export async function addTooth(
  db: Db,
  actor: StaffRow,
  patientId: string,
  input: { tooth: number; condition: string; surface?: string; note?: string; visitId?: string },
) {
  return db.transaction(async (tx) => {
    await assertCanSeePatient(tx, actor, patientId);
    const record = await repo.insertTooth(tx, {
      patientId,
      tooth: input.tooth,
      condition: input.condition,
      surface: input.surface ?? '',
      note: input.note ?? '',
      visitId: input.visitId ?? null,
      createdBy: actor.id,
    });
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'tooth.create', 'tooth_record', record.id, {
      patientId,
      tooth: input.tooth,
    });
    return record;
  });
}
