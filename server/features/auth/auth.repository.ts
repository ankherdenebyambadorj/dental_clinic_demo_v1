import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { patientAccounts, staff, staffInvites, type StaffRole } from '../../db/schema';

export async function findStaffByAuthUser(db: Executor, authUserId: string) {
  const [row] = await db.select().from(staff).where(eq(staff.authUserId, authUserId));
  return row ?? null;
}

export async function findStaffByEmail(db: Executor, email: string) {
  const [row] = await db.select().from(staff).where(eq(staff.email, email));
  return row ?? null;
}

export async function linkStaffAuthUser(db: Executor, staffId: string, authUserId: string) {
  const [row] = await db
    .update(staff)
    .set({ authUserId, updatedAt: new Date() })
    .where(eq(staff.id, staffId))
    .returning();
  return row;
}

export async function findOpenInvite(db: Executor, email: string) {
  const [row] = await db
    .select()
    .from(staffInvites)
    .where(and(eq(staffInvites.email, email), isNull(staffInvites.acceptedAt), isNull(staffInvites.revokedAt)))
    .for('update');
  return row ?? null;
}

export async function markInviteAccepted(db: Executor, inviteId: string, staffId: string) {
  await db
    .update(staffInvites)
    .set({ acceptedAt: new Date(), acceptedStaffId: staffId })
    .where(eq(staffInvites.id, inviteId));
}

export async function insertStaff(
  db: Executor,
  values: { email: string; authUserId: string; role: StaffRole; branchId: string | null; fullName: string },
) {
  const [row] = await db.insert(staff).values(values).returning();
  return row;
}

export async function lockFirstAdmin(db: Executor) {
  await db.execute(sql`select pg_advisory_xact_lock(hashtext('dental.first_admin'))`);
}

export async function countActiveAdmins(db: Executor): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(staff)
    .where(and(eq(staff.role, 'admin'), eq(staff.active, true)));
  return row.n;
}

export async function findPatientAccount(db: Executor, authUserId: string) {
  const [row] = await db.select().from(patientAccounts).where(eq(patientAccounts.authUserId, authUserId));
  return row ?? null;
}
