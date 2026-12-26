import { aliasedTable, and, desc, eq, gt, gte, inArray, isNull, ne, notExists, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import {
  announcementReads,
  announcements,
  appointments,
  patientAccounts,
  patients,
  services,
  staff,
  staffNotes,
  staffRequests,
} from '../../db/schema';
import type { StaffRow } from '../auth/auth.types';
import { listReminders } from '../reminders/reminders.service';

/** Where a bell item opens on /staff: a side-rail section and, if needed, one of its tabs. */
export interface BellTarget {
  section: 'home' | 'booking' | 'patients' | 'profile';
  tab?: string;
}

export interface BellItem {
  /** Stable per item and state, so a seen mark stays until something new happens. */
  key: string;
  kind: 'request' | 'request_answer' | 'announcement' | 'note' | 'booking' | 'flagged' | 'call' | 'link';
  title: string;
  text: string;
  /** When it happened (ISO). */
  at: string;
  go: BellTarget;
}

const DAY = 24 * 60 * 60 * 1000;
const dotDate = (iso: string) => iso.slice(0, 10).replaceAll('-', '.');
const KIND_LABEL = { leave: 'Чөлөөний хүсэлт', swap: 'Ээлж солих хүсэлт' } as const;
const fromStaff = aliasedTable(staff, 'from_staff');

/** Everything waiting for this staff member, newest first. Each source checks the viewer's role. */
export async function bellItems(db: Db, now: Date, viewer: StaffRow): Promise<BellItem[]> {
  const parts = await Promise.all([
    announcementItems(db, now, viewer),
    noteItems(db, viewer),
    viewer.role === 'admin' ? pendingRequestItems(db) : [],
    answerItems(db, now, viewer),
    bookingItems(db, now, viewer),
    viewer.role === 'doctor' ? [] : linkItems(db),
    viewer.role === 'reception' ? callItems(db, now) : [],
  ]);
  return parts
    .flat()
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 60);
}

async function announcementItems(db: Db, now: Date, viewer: StaffRow): Promise<BellItem[]> {
  const rows = await db
    .select({ id: announcements.id, title: announcements.title, at: announcements.createdAt, by: staff.fullName })
    .from(announcements)
    .innerJoin(staff, eq(staff.id, announcements.createdBy))
    .where(
      and(
        isNull(announcements.removedAt),
        ne(announcements.createdBy, viewer.id),
        gt(announcements.createdAt, new Date(Math.min(now.getTime(), Date.now()) - 30 * DAY)),
        notExists(
          db
            .select({ one: sql`1` })
            .from(announcementReads)
            .where(
              and(eq(announcementReads.announcementId, announcements.id), eq(announcementReads.staffId, viewer.id)),
            ),
        ),
      ),
    )
    .orderBy(desc(announcements.createdAt))
    .limit(20);
  return rows.map((r) => ({
    key: `ann:${r.id}`,
    kind: 'announcement',
    title: r.title,
    text: `Мэдэгдэл · ${r.by}`,
    at: r.at.toISOString(),
    go: { section: 'home' },
  }));
}

async function noteItems(db: Db, viewer: StaffRow): Promise<BellItem[]> {
  const rows = await db
    .select({ id: staffNotes.id, body: staffNotes.body, at: staffNotes.createdAt, from: fromStaff.fullName })
    .from(staffNotes)
    .innerJoin(fromStaff, eq(fromStaff.id, staffNotes.createdBy))
    .where(and(eq(staffNotes.toStaffId, viewer.id), isNull(staffNotes.readAt)))
    .orderBy(desc(staffNotes.createdAt))
    .limit(20);
  return rows.map((r) => ({
    key: `note:${r.id}`,
    kind: 'note',
    title: 'Танд тэмдэглэл ирлээ',
    text: `${r.from}: ${r.body.length > 80 ? `${r.body.slice(0, 79)}…` : r.body}`,
    at: r.at.toISOString(),
    go: { section: 'home' },
  }));
}

async function pendingRequestItems(db: Db): Promise<BellItem[]> {
  const rows = await db
    .select({ request: staffRequests, name: staff.fullName })
    .from(staffRequests)
    .innerJoin(staff, eq(staff.id, staffRequests.staffId))
    .where(eq(staffRequests.status, 'pending'))
    .orderBy(desc(staffRequests.createdAt))
    .limit(30);
  return rows.map(({ request: r, name }) => ({
    key: `req:${r.id}`,
    kind: 'request',
    title: KIND_LABEL[r.kind],
    text: `${name} · ${dotDate(r.workDate)} · ${r.reason}`,
    at: r.createdAt.toISOString(),
    go: { section: 'profile', tab: 'requests' },
  }));
}

/** The admin's answer to my own requests, for two weeks. */
async function answerItems(db: Db, now: Date, viewer: StaffRow): Promise<BellItem[]> {
  const rows = await db
    .select()
    .from(staffRequests)
    .where(
      and(
        eq(staffRequests.staffId, viewer.id),
        inArray(staffRequests.status, ['approved', 'rejected']),
        gte(staffRequests.decidedAt, new Date(now.getTime() - 14 * DAY)),
      ),
    )
    .orderBy(desc(staffRequests.decidedAt))
    .limit(20);
  return rows.map((r) => ({
    key: `answer:${r.id}:${r.status}`,
    kind: 'request_answer',
    title: `${KIND_LABEL[r.kind]} ${r.status === 'approved' ? 'зөвшөөрөгдлөө' : 'татгалзагдлаа'}`,
    text: [dotDate(r.workDate), r.decideNote].filter(Boolean).join(' · '),
    at: (r.decidedAt ?? r.createdAt).toISOString(),
    go: { section: 'profile', tab: 'schedule' },
  }));
}

/** Bookings made from the website or the patient app in the last day, and upcoming ⚠️ ones. */
async function bookingItems(db: Db, now: Date, viewer: StaffRow): Promise<BellItem[]> {
  const mine = viewer.role === 'doctor' ? eq(appointments.doctorId, viewer.id) : undefined;
  const rows = await db
    .select({
      id: appointments.id,
      startsAt: appointments.startsAt,
      createdAt: appointments.createdAt,
      source: appointments.source,
      needsReview: appointments.needsReview,
      patient: patients.fullName,
      service: services.name,
    })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .where(
      and(
        mine,
        gte(appointments.startsAt, now),
        sql`${appointments.status} in ('requested', 'confirmed')`,
        sql`(${appointments.needsReview} or (${appointments.source} <> 'staff' and ${appointments.createdAt} > ${new Date(now.getTime() - DAY)}))`,
      ),
    )
    .orderBy(desc(appointments.createdAt))
    .limit(30);
  return rows.map((r) => ({
    key: `${r.needsReview ? 'flag' : 'booking'}:${r.id}`,
    kind: r.needsReview ? 'flagged' : 'booking',
    title: r.needsReview ? 'Шалгах захиалга (өмнө нь ирээгүй)' : 'Шинэ онлайн захиалга',
    text: `${r.patient} · ${r.service}`,
    at: r.createdAt.toISOString(),
    go: { section: 'booking' },
  }));
}

async function linkItems(db: Db): Promise<BellItem[]> {
  const rows = await db
    .select({ id: patientAccounts.id, at: patientAccounts.createdAt, name: patientAccounts.fullName })
    .from(patientAccounts)
    .where(eq(patientAccounts.status, 'pending'))
    .orderBy(desc(patientAccounts.createdAt))
    .limit(20);
  return rows.map((r) => ({
    key: `link:${r.id}`,
    kind: 'link',
    title: 'Өвчтөний бүртгэл баталгаажуулах',
    text: r.name,
    at: r.at.toISOString(),
    go: { section: 'patients' },
  }));
}

/** Reception's calls for today (the same list as «Дуудлага» on Нүүр). */
async function callItems(db: Db, now: Date): Promise<BellItem[]> {
  const { calls, inform } = await listReminders(db, now, undefined);
  const item = (kind: 'call' | 'inform') => (a: (typeof calls)[number] | (typeof inform)[number]) => ({
    key: `${kind}:${a.id}:${a.startsAt.toISOString()}`,
    kind: 'call' as const,
    title: kind === 'call' ? 'Сануулах дуудлага' : 'Мэдэгдэх дуудлага',
    text: a.patientName,
    at: a.startsAt.toISOString(),
    go: { section: 'home' } as BellTarget,
  });
  return [...inform.map(item('inform')), ...calls.map(item('call'))];
}
