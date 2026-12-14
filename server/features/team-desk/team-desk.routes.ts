import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { dateField, idField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as ann from './announcements.service';
import * as clock from './clock.service';
import * as notes from './notes.service';
import * as requests from './requests.service';
import * as tv from './tv.service';

const text = (what: string, min: number, max: number) =>
  z
    .string({ message: `${what} бичнэ үү.` })
    .trim()
    .min(min, { message: `${what} ${min}-${max} тэмдэгт байна.` })
    .max(max, { message: `${what} ${min}-${max} тэмдэгт байна.` });

const announcementSchema = z.object({
  title: text('Гарчгаа', 2, 120),
  body: text('Мэдэгдлээ', 1, 4000),
  pinned: z.boolean().default(false),
});
const noteSchema = z.object({
  toStaffId: idField('Ажилтан'),
  body: text('Тэмдэглэлээ', 1, 1000),
  appointmentId: idField('Цаг').nullish(),
  fileId: idField('Файл').nullish(),
});
const requestSchema = z.object({
  kind: z.enum(['leave', 'swap'], { message: 'Хүсэлтийн төрлөө сонгоно уу.' }),
  workDate: dateField,
  swapStaffId: idField('Эмч').nullish(),
  reason: text('Шалтгаанаа', 2, 300),
});
const decideSchema = z.object({ approve: z.boolean(), note: z.string().trim().max(300).default('') });
const monthSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Сараа YYYY-MM хэлбэрээр сонгоно уу.' }),
});
const tvSchema = z.object({
  branchId: idField('Салбар'),
  label: z.string().trim().max(60, { message: 'Нэр 60 тэмдэгтээс хэтрэхгүй.' }).default(''),
});

/** Step 3A: announcements, notes to a named person, leave and swaps, clock in/out, waiting room TV. */
export function teamDeskRoutes(deps: AppDeps): Router {
  const r = Router();
  const anyStaff = requireStaff();
  const now = () => deps.clock.now();

  // Announcements
  r.get(
    '/announcements',
    anyStaff,
    handle(async (req, res) => void res.json(await ann.listAnnouncements(deps.db, currentStaff(req)))),
  );
  r.post(
    '/announcements',
    requireStaff('announcements.manage'),
    handle(async (req, res) => {
      const row = await ann.createAnnouncement(deps.db, currentStaff(req), parseInput(announcementSchema, req.body));
      res.status(201).json({ announcement: row });
    }),
  );
  r.post(
    '/announcements/:id/read',
    anyStaff,
    handle(async (req, res) => {
      await ann.markRead(deps.db, currentStaff(req), paramId(req));
      res.json({ ok: true });
    }),
  );
  r.post(
    '/announcements/:id/pin',
    requireStaff('announcements.manage'),
    handle(async (req, res) => {
      const { pinned } = parseInput(z.object({ pinned: z.boolean() }), req.body);
      res.json({ announcement: await ann.setPinned(deps.db, currentStaff(req), paramId(req), pinned) });
    }),
  );
  r.post(
    '/announcements/:id/remove',
    requireStaff('announcements.manage'),
    handle(
      async (req, res) =>
        void res.json({ announcement: await ann.removeAnnouncement(deps.db, currentStaff(req), paramId(req)) }),
    ),
  );

  // Notes to a named staff member
  r.post(
    '/patients/:id/notes',
    requireStaff('patients.view'),
    handle(async (req, res) => {
      const row = await notes.createNote(deps.db, currentStaff(req), paramId(req), parseInput(noteSchema, req.body));
      res.status(201).json({ note: row });
    }),
  );
  r.get(
    '/patients/:id/notes',
    requireStaff('patients.view'),
    handle(
      async (req, res) => void res.json({ notes: await notes.patientNotes(deps.db, currentStaff(req), paramId(req)) }),
    ),
  );
  r.get(
    '/notes/inbox',
    anyStaff,
    handle(async (req, res) => void res.json({ notes: await notes.inbox(deps.db, currentStaff(req)) })),
  );
  r.post(
    '/notes/:id/read',
    anyStaff,
    handle(
      async (req, res) =>
        void res.json({ note: await notes.markNoteRead(deps.db, currentStaff(req), paramId(req), now()) }),
    ),
  );

  // Leave and shift swaps
  r.post(
    '/staff-requests',
    anyStaff,
    handle(async (req, res) => {
      const row = await requests.createRequest(deps.db, now(), currentStaff(req), parseInput(requestSchema, req.body));
      res.status(201).json({ request: row });
    }),
  );
  r.get(
    '/staff-requests/mine',
    anyStaff,
    handle(async (req, res) => void res.json({ requests: await requests.myRequests(deps.db, currentStaff(req)) })),
  );
  r.get(
    '/staff-schedule/mine',
    anyStaff,
    handle(async (req, res) => void res.json({ days: await requests.mySchedule(deps.db, now(), currentStaff(req)) })),
  );
  r.post(
    '/staff-requests/:id/cancel',
    anyStaff,
    handle(
      async (req, res) =>
        void res.json({ request: await requests.cancelRequest(deps.db, currentStaff(req), paramId(req)) }),
    ),
  );
  r.get(
    '/staff-requests',
    requireStaff('staffRequests.decide'),
    handle(async (_req, res) => void res.json({ requests: await requests.allRequests(deps.db) })),
  );
  r.post(
    '/staff-requests/:id/decide',
    requireStaff('staffRequests.decide'),
    handle(async (req, res) => {
      const { approve, note } = parseInput(decideSchema, req.body);
      res.json({
        request: await requests.decideRequest(deps.db, now(), currentStaff(req), paramId(req), approve, note),
      });
    }),
  );

  // Clock in and out
  r.get(
    '/clock',
    anyStaff,
    handle(async (req, res) => void res.json(await clock.clockState(deps.db, now(), currentStaff(req)))),
  );
  r.post(
    '/clock/in',
    anyStaff,
    handle(async (req, res) => void res.json(await clock.clockIn(deps.db, now(), currentStaff(req)))),
  );
  r.post(
    '/clock/out',
    anyStaff,
    handle(async (req, res) => void res.json(await clock.clockOut(deps.db, now(), currentStaff(req)))),
  );
  r.get(
    '/time-entries/summary',
    requireStaff('timesheets.view'),
    handle(async (req, res) => {
      const { month } = parseInput(monthSchema, req.query);
      res.json({ month, rows: await clock.monthMinutes(deps.db, month) });
    }),
  );

  // Waiting room TV
  r.get(
    '/tv-links',
    requireStaff('tv.manage'),
    handle(async (_req, res) => void res.json({ links: await tv.listTvLinks(deps.db) })),
  );
  r.post(
    '/tv-links',
    requireStaff('tv.manage'),
    handle(async (req, res) => {
      const { row, url } = await tv.createTvLink(deps.db, currentStaff(req), parseInput(tvSchema, req.body));
      res.status(201).json({ link: { id: row.id, label: row.label }, url });
    }),
  );
  r.post(
    '/tv-links/:id/revoke',
    requireStaff('tv.manage'),
    handle(async (req, res) => {
      await tv.revokeTvLink(deps.db, currentStaff(req), paramId(req));
      res.json({ ok: true });
    }),
  );
  r.get(
    '/public/tv/:token',
    handle(async (req, res) => {
      const token = String(req.params.token ?? '');
      res.set('Cache-Control', 'no-store');
      res.json(await tv.tvQueue(deps.db, now(), token));
    }),
  );
  return r;
}
