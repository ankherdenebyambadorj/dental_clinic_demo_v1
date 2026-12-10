import type { patientAccounts, staff } from '../../db/schema';
import type { VerifiedIdentity } from '../../auth/verifier';

export type StaffRow = typeof staff.$inferSelect;
export type PatientAccountRow = typeof patientAccounts.$inferSelect;

export type Principal =
  | { kind: 'staff'; identity: VerifiedIdentity; staff: StaffRow }
  | { kind: 'patient'; identity: VerifiedIdentity; account: PatientAccountRow }
  | { kind: 'none'; identity: VerifiedIdentity };
