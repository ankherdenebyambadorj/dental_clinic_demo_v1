import { eq, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { staff } from '../../db/schema';
import { writeAudit, SYSTEM_ACTOR } from '../../lib/audit';
import type { VerifiedIdentity } from '../../auth/verifier';
import * as repo from './auth.repository';
import { unauthorized } from '../../lib/errors';
import { getSettings } from '../settings/settings.repository';
import type { Principal, StaffRow } from './auth.types';

/** Steps of resolvePrincipal, reported for logs so Render shows where a slow sign-in stopped. */
export type ResolveStep = 'staff_lookup' | 'claim_staff' | 'first_admin_lock' | 'patient_lookup';

export interface ResolveOptions {
  /** Statement and lock limit inside the claim transaction. */
  dbTimeoutMs: number;
  onStep?: (step: ResolveStep) => void;
  /** Runs once a new or linked staff row is committed, so open team lists can load again. */
  onClaimed?: () => void;
}

/**
 * Works out who a verified Google identity is.
 * Order: known staff -> staff invite -> first admin -> patient account -> nobody.
 * Only a verified email can become staff.
 */
export async function resolvePrincipal(
  db: Db,
  identity: VerifiedIdentity,
  adminEmail: string | null,
  options: ResolveOptions,
): Promise<Principal> {
  const step = options.onStep ?? (() => undefined);
  if (identity.anonymous) {
    // A code-only device is never staff. While the clinic has neither the reception code nor
    // SMS on, it is signed out.
    const settings = await getSettings(db);
    if (!settings.codeSignInEnabled && !settings.smsEnabled) throw unauthorized();
    step('patient_lookup');
    const account = await repo.findPatientAccount(db, identity.userId);
    return account ? { kind: 'patient', identity, account } : { kind: 'none', identity };
  }
  step('staff_lookup');
  const known = await repo.findStaffByAuthUser(db, identity.userId);
  if (known) return known.active ? { kind: 'staff', identity, staff: known } : { kind: 'none', identity };

  if (identity.emailVerified) {
    step('claim_staff');
    const claimed = await claimStaff(db, identity, adminEmail, options);
    if (claimed) {
      if (claimed.isNew) options.onClaimed?.();
      return { kind: 'staff', identity, staff: claimed.staff };
    }
  }

  step('patient_lookup');
  const account = await repo.findPatientAccount(db, identity.userId);
  if (account) return { kind: 'patient', identity, account };
  return { kind: 'none', identity };
}

async function claimStaff(
  db: Db,
  identity: VerifiedIdentity,
  adminEmail: string | null,
  options: ResolveOptions,
): Promise<{ staff: StaffRow; isNew: boolean } | null> {
  return db.transaction(async (tx) => {
    // A waiting lock or a slow statement fails (and rolls back) instead of holding the request forever.
    const limit = `${Math.max(1, Math.round(options.dbTimeoutMs))}ms`;
    await tx.execute(
      sql`select set_config('lock_timeout', ${limit}, true), set_config('statement_timeout', ${limit}, true)`,
    );
    const firstAdminCandidate = Boolean(adminEmail && identity.email === adminEmail);
    // Right after Google sign-in the browser sends several /api/me at once. Take the lock first,
    // so a request that waited sees the admin the first one created instead of answering "none".
    if (firstAdminCandidate) {
      options.onStep?.('first_admin_lock');
      await repo.lockFirstAdmin(tx);
    }
    const claimedMeanwhile = await repo.findStaffByAuthUser(tx, identity.userId);
    if (claimedMeanwhile) return claimedMeanwhile.active ? { staff: claimedMeanwhile, isNew: false } : null;

    const existing = await repo.findStaffByEmail(tx, identity.email);
    if (existing && !existing.authUserId && existing.active) {
      const linked = await repo.linkStaffAuthUser(tx, existing.id, identity.userId);
      await writeAudit(tx, SYSTEM_ACTOR, 'staff.link_account', 'staff', linked.id);
      return { staff: linked, isNew: true };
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
      return { staff: created, isNew: true };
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
      return { staff: admin, isNew: true };
    }
    return null;
  });
}
