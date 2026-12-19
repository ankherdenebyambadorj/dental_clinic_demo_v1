import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { dateTimeField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as admin from './clock-admin.service';
import * as clock from './clock.service';

const LOCATION_MESSAGE = 'Байршил тодорхойлогдсонгүй. Хөтөчид байршлын зөвшөөрөл өгөөд дахин оролдоно уу.';
const coordinate = (limit: number) => z.number({ message: LOCATION_MESSAGE }).min(-limit).max(limit);

/** The browser's location fix. Only used to decide inside/outside; never stored. */
const fixSchema = z.object(
  {
    latitude: coordinate(90),
    longitude: coordinate(180),
    accuracy: z.number({ message: LOCATION_MESSAGE }).min(0).max(100_000),
  },
  { message: LOCATION_MESSAGE },
);
const monthSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Сараа YYYY-MM хэлбэрээр сонгоно уу.' }),
});
const correctSchema = z
  .object({
    clockIn: dateTimeField,
    clockOut: dateTimeField,
    reason: z
      .string({ message: 'Засварын шалтгаанаа бичнэ үү.' })
      .trim()
      .min(3, { message: 'Засварын шалтгаанаа бичнэ үү (3-300 тэмдэгт).' })
      .max(300, { message: 'Засварын шалтгаанаа бичнэ үү (3-300 тэмдэгт).' }),
  })
  .strict();

/** Ирц: clock in and out at the clinic only; the admin reads and corrects the month. */
export function clockRoutes(deps: AppDeps): Router {
  const r = Router();
  const anyStaff = requireStaff();
  const now = () => deps.clock.now();

  r.get(
    '/clock',
    anyStaff,
    handle(async (req, res) => void res.json(await clock.clockState(deps.db, now(), currentStaff(req)))),
  );
  r.post(
    '/clock/in',
    anyStaff,
    handle(async (req, res) => {
      const fix = parseInput(fixSchema, req.body);
      res.json(await clock.clockIn(deps.db, now(), currentStaff(req), fix));
    }),
  );
  r.post(
    '/clock/out',
    anyStaff,
    handle(async (req, res) => {
      const fix = parseInput(fixSchema, req.body);
      res.json(await clock.clockOut(deps.db, now(), currentStaff(req), fix));
    }),
  );
  r.get(
    '/time-entries/summary',
    requireStaff('timesheets.view'),
    handle(async (req, res) => {
      const { month } = parseInput(monthSchema, req.query);
      res.json({ month, rows: await clock.monthMinutes(deps.db, month, now()) });
    }),
  );
  r.get(
    '/time-entries',
    requireStaff('timesheets.view'),
    handle(async (req, res) => {
      const { month } = parseInput(monthSchema, req.query);
      res.json({ month, entries: await admin.monthEntries(deps.db, now(), month) });
    }),
  );
  r.patch(
    '/time-entries/:id',
    requireStaff('timesheets.correct'),
    handle(async (req, res) => {
      const input = parseInput(correctSchema, req.body);
      res.json({ entry: await admin.correctEntry(deps.db, now(), currentStaff(req), paramId(req), input) });
    }),
  );
  return r;
}
