import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { announcementReads, announcements, staff } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';

const actorOf = (s: StaffRow) => ({ kind: 'staff' as const, id: s.id });

/** Pinned posts first, then the newest. Only the admin sees who has read each post. */
export async function listAnnouncements(db: Db, viewer: StaffRow) {
  const rows = await db
    .select({
      id: announcements.id,
      title: announcements.title,
      body: announcements.body,
      pinned: announcements.pinned,
      createdAt: announcements.createdAt,
      authorName: staff.fullName,
    })
    .from(announcements)
    .innerJoin(staff, eq(staff.id, announcements.createdBy))
    .where(isNull(announcements.removedAt))
    .orderBy(desc(announcements.pinned), desc(announcements.createdAt))
    .limit(50);
  const reads =
    rows.length === 0
      ? []
      : await db
          .select({
            announcementId: announcementReads.announcementId,
            staffId: announcementReads.staffId,
            readAt: announcementReads.readAt,
            name: staff.fullName,
          })
          .from(announcementReads)
          .innerJoin(staff, eq(staff.id, announcementReads.staffId))
          .where(
            inArray(
              announcementReads.announcementId,
              rows.map((r) => r.id),
            ),
          );
  const count = await db.$count(staff, eq(staff.active, true));
  return {
    staffCount: count,
    items: rows.map((r) => {
      const mine = reads.filter((x) => x.announcementId === r.id);
      return {
        ...r,
        readByMe: mine.some((x) => x.staffId === viewer.id),
        readCount: mine.length,
        ...(viewer.role === 'admin' ? { readers: mine.map((x) => ({ name: x.name, readAt: x.readAt })) } : {}),
      };
    }),
  };
}

export async function createAnnouncement(
  db: Db,
  actor: StaffRow,
  input: { title: string; body: string; pinned: boolean },
) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(announcements)
      .values({ ...input, createdBy: actor.id })
      .returning();
    await writeAudit(tx, actorOf(actor), 'announcement.create', 'announcement', row.id, { pinned: input.pinned });
    return row;
  });
}

async function mustFind(db: Db, id: string) {
  const [row] = await db
    .select()
    .from(announcements)
    .where(and(eq(announcements.id, id), isNull(announcements.removedAt)));
  if (!row) throw notFound('Мэдэгдэл олдсонгүй. Хуудсаа шинэчилнэ үү.');
  return row;
}

export async function markRead(db: Db, actor: StaffRow, id: string) {
  await mustFind(db, id);
  await db.insert(announcementReads).values({ announcementId: id, staffId: actor.id }).onConflictDoNothing();
}

export async function setPinned(db: Db, actor: StaffRow, id: string, pinned: boolean) {
  await mustFind(db, id);
  return db.transaction(async (tx) => {
    const [row] = await tx.update(announcements).set({ pinned }).where(eq(announcements.id, id)).returning();
    await writeAudit(tx, actorOf(actor), 'announcement.pin', 'announcement', id, { pinned });
    return row;
  });
}

export async function removeAnnouncement(db: Db, actor: StaffRow, id: string) {
  await mustFind(db, id);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(announcements)
      .set({ removedAt: new Date(), removedBy: actor.id })
      .where(eq(announcements.id, id))
      .returning();
    await writeAudit(tx, actorOf(actor), 'announcement.remove', 'announcement', id, {});
    return row;
  });
}
