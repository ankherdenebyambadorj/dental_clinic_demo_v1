import { createHash, randomBytes } from 'node:crypto';
import { and, asc, desc, eq, gte, inArray, isNull, lt } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { appointments, branches, patients, rooms, tvLinks } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { badRequest, notFound } from '../../lib/errors';
import { addMinutes, zonedParts, zonedToUtc } from '../../lib/time';
import type { StaffRow } from '../auth/auth.types';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** "Туршилт Бат" → "Т.Б". Never the full name or phone on a public screen. */
export function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  return parts.map((p) => p.charAt(0).toUpperCase()).join('.') || '?';
}

export async function createTvLink(db: Db, actor: StaffRow, input: { branchId: string; label: string }) {
  const [branch] = await db.select({ id: branches.id }).from(branches).where(eq(branches.id, input.branchId));
  if (!branch) throw badRequest('invalid_branch', 'Салбар олдсонгүй. Салбараа дахин сонгоно уу.');
  const token = randomBytes(24).toString('base64url');
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(tvLinks)
      .values({ tokenHash: hash(token), branchId: input.branchId, label: input.label, createdBy: actor.id })
      .returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'tv_link.create', 'tv_link', row.id, {
      branchId: input.branchId,
    });
    // The token is shown once; only its hash is kept.
    return { row, url: `/tv/${token}` };
  });
}

export async function listTvLinks(db: Db) {
  return db
    .select({ id: tvLinks.id, label: tvLinks.label, branchName: branches.name, createdAt: tvLinks.createdAt })
    .from(tvLinks)
    .innerJoin(branches, eq(branches.id, tvLinks.branchId))
    .where(isNull(tvLinks.revokedAt))
    .orderBy(desc(tvLinks.createdAt));
}

export async function revokeTvLink(db: Db, actor: StaffRow, id: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(tvLinks)
      .set({ revokedAt: new Date(), revokedBy: actor.id })
      .where(and(eq(tvLinks.id, id), isNull(tvLinks.revokedAt)))
      .returning();
    if (!row) throw notFound('Холбоос олдсонгүй.');
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'tv_link.revoke', 'tv_link', id, {});
    return row;
  });
}

const STATUS_ORDER = ['in_treatment', 'arrived', 'confirmed'] as const;

/** Today's queue of the link's branch: initials, time, room and where each person is. */
export async function tvQueue(db: Db, now: Date, token: string) {
  const [link] = await db
    .select({ branchId: tvLinks.branchId, branchName: branches.name })
    .from(tvLinks)
    .innerJoin(branches, eq(branches.id, tvLinks.branchId))
    .where(and(eq(tvLinks.tokenHash, hash(token)), isNull(tvLinks.revokedAt)));
  if (!link) throw notFound('Энэ холбоос хүчингүй болсон. Ресепшнээс шинэ холбоос авна уу.');
  const start = zonedToUtc(zonedParts(now).date, 0);
  const rows = await db
    .select({
      startsAt: appointments.startsAt,
      status: appointments.status,
      fullName: patients.fullName,
      room: rooms.name,
    })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .leftJoin(rooms, eq(rooms.id, appointments.roomId))
    .where(
      and(
        eq(appointments.branchId, link.branchId),
        inArray(appointments.status, [...STATUS_ORDER]),
        gte(appointments.startsAt, start),
        lt(appointments.startsAt, addMinutes(start, 24 * 60)),
      ),
    )
    .orderBy(asc(appointments.startsAt));
  const hhmm = (d: Date) => {
    const m = zonedParts(d).minutes;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  return {
    branchName: link.branchName,
    items: rows.map((r) => ({
      initials: initials(r.fullName),
      time: hhmm(r.startsAt),
      room: r.room,
      status: r.status as (typeof STATUS_ORDER)[number],
    })),
  };
}
