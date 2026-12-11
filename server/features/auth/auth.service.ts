import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { staff } from '../../db/schema';
import { writeAudit, SYSTEM_ACTOR } from '../../lib/audit';
import type { VerifiedIdentity } from '../../auth/verifier';
import * as repo from './auth.repository';
import type { Principal, StaffRow } from './auth.types';

/**
 * Works out who a verified Google identity is.
 * Order: known staff -> staff invite -> first admin -> patient account -> nobody.
 * Only a verified email can become staff.
 */
export async function resolvePrincipal(
  db: Db,
  identity: VerifiedIdentity,
  adminEmail: string | null,
): Promise<Principal> {
  const known = await repo.findStaffByAuthUser(db, identity.userId);
  if (known) return known.active ? { kind: 'staff', identity, staff: known } : { kind: 'none', identity };

  if (identity.emailVerified) {
    const claimed = await claimStaff(db, identity, adminEmail);
    if (claimed) return { kind: 'staff', identity, staff: claimed };
  }

  const account = await repo.findPatientAccount(db, identity.userId);
  if (account) return { kind: 'patient', identity, account };
  return { kind: 'none', identity };
}

async function claimStaff(db: Db, identity: VerifiedIdentity, adminEmail: string | null): Promise<StaffRow | null> {
  return db.transaction(async (tx) => {
    const firstAdminCandidate = Boolean(adminEmail && identity.email === adminEmail);
    // Right after Google sign-in the browser sends several /api/me at once. Take the lock first,
    // so a request that waited sees the admin the first one created instead of answering "none".
    if (firstAdminCandidate) await repo.lockFirstAdmin(tx);
    const claimedMeanwhile = await repo.findStaffByAuthUser(tx, identity.userId);
    if (claimedMeanwhile) return claimedMeanwhile.active ? claimedMeanwhile : null;

    const existing = await repo.findStaffByEmail(tx, identity.email);
    if (existing && !existing.authUserId && existing.active) {
      const linked = await repo.linkStaffAuthUser(tx, existing.id, identity.userId);
      await writeAudit(tx, SYSTEM_ACTOR, 'staff.link_account', 'staff', linked.id);
      return linked;
    }

    const invite = await repo.findOpenInvite(tx, identity.email);
    if (invite && !existing) {
      const created = await repo.insertStaff(tx, {
        email: identity.email,
        authUserId: identity.userId,
        role: invite.role,
        branchId: invite.branchId,
        fullName: invite.fullName,
      });
      await repo.markInviteAccepted(tx, invite.id, created.id);
      await writeAudit(tx, SYSTEM_ACTOR, 'staff.create_from_invite', 'staff', created.id, {
        inviteId: invite.id,
        role: created.role,
      });
      return created;
    }

    if (firstAdminCandidate) {
      if ((await repo.countActiveAdmins(tx)) > 0) return null;
      const admin = existing
        ? (
            await tx
              .update(staff)
              .set({ role: 'admin', active: true, authUserId: identity.userId, updatedAt: new Date() })
              .where(eq(staff.id, existing.id))
              .returning()
          )[0]
        : await repo.insertStaff(tx, {
            email: identity.email,
            authUserId: identity.userId,
            role: 'admin',
            branchId: null,
            fullName: '',
          });
      await writeAudit(tx, SYSTEM_ACTOR, 'staff.create_first_admin', 'staff', admin.id);
      return admin;
    }
    return null;
  });
}
