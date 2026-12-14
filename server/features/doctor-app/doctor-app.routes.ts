import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { dateField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as service from './doctor-app.service';
import * as gaps from './free-gaps.service';

const scheduleSchema = z.object({
  from: dateField,
  days: z.coerce
    .number({ message: 'Хоногийн тоо буруу байна.' })
    .int()
    .min(1, { message: 'Хоногийн тоо 1-14 байна.' })
    .max(14, { message: 'Хоногийн тоо 1-14 байна.' })
    .default(7),
});

const gapSchema = z.object({
  startsAt: z.coerce.date({ message: 'Эхлэх цаг буруу байна.' }),
  endsAt: z.coerce.date({ message: 'Дуусах цаг буруу байна.' }),
});

/** The doctor app (/doctor). Doctors only; everything is the signed-in doctor's own. */
export function doctorAppRoutes(deps: AppDeps): Router {
  const r = Router();
  const guard = requireStaff('doctorApp.use');

  r.get(
    '/doctor/schedule',
    guard,
    handle(async (req, res) => {
      const { from, days } = parseInput(scheduleSchema, req.query);
      res.json({ days: await service.schedule(deps.db, deps.clock.now(), currentStaff(req), from, days) });
    }),
  );

  r.get(
    '/doctor/profile',
    guard,
    handle(async (req, res) => {
      res.json({ profile: await service.profile(deps.db, deps.storage, currentStaff(req)) });
    }),
  );
  r.post(
    '/doctor/free-gaps',
    guard,
    handle(async (req, res) => {
      const { startsAt, endsAt } = parseInput(gapSchema, req.body);
      const gap = await gaps.offerGap(deps.db, deps.clock.now(), currentStaff(req), startsAt, endsAt);
      res.status(201).json({ gap });
    }),
  );

  // Reception and admin see the offers and close them once handled.
  r.get(
    '/free-gaps',
    requireStaff('appointments.manage'),
    handle(async (_req, res) => {
      res.json({ gaps: await gaps.listOpenGaps(deps.db, deps.clock.now()) });
    }),
  );

  r.post(
    '/free-gaps/:id/dismiss',
    requireStaff('appointments.manage'),
    handle(async (req, res) => {
      res.json({ gap: await gaps.dismissGap(deps.db, deps.clock.now(), currentStaff(req), paramId(req)) });
    }),
  );
  return r;
}
