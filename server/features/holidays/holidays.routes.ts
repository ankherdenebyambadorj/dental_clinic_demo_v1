import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle } from '../../lib/http';
import { dateField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as holidays from './holidays.service';

const holidaySchema = z
  .object({
    day: dateField,
    name: z
      .string({ message: 'Амралтын өдрийн нэрийг бичнэ үү.' })
      .trim()
      .min(1, { message: 'Амралтын өдрийн нэрийг бичнэ үү. Жишээ: Цагаан сар' })
      .max(80, { message: 'Нэр 80 тэмдэгтээс хэтрэхгүй.' }),
  })
  .strict();

/** Public holidays: everyone may see them, only the admin changes them. */
export function holidayRoutes(deps: AppDeps): Router {
  const r = Router();
  r.get(
    '/holidays',
    requireStaff('appointments.view'),
    handle(async (_req, res) => void res.json({ holidays: await holidays.listHolidays(deps.db, deps.clock.now()) })),
  );
  r.post(
    '/holidays',
    requireStaff('settings.manage'),
    handle(async (req, res) => {
      const input = parseInput(holidaySchema, req.body);
      res.status(201).json(await holidays.addHoliday(deps.db, deps.clock.now(), currentStaff(req), input));
    }),
  );
  r.delete(
    '/holidays/:day',
    requireStaff('settings.manage'),
    handle(async (req, res) => {
      const day = parseInput(dateField, req.params.day);
      res.json({ holiday: await holidays.removeHoliday(deps.db, currentStaff(req), day) });
    }),
  );
  return r;
}
