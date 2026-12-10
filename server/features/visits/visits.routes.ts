import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { idField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as service from './visits.service';

const noteField = z.string({ message: 'Тэмдэглэл буруу байна.' }).max(10_000, { message: 'Тэмдэглэл хэт урт байна.' });

export function visitRoutes(deps: AppDeps): Router {
  const r = Router();
  const guard = requireStaff('visits.work');

  r.post(
    '/visits',
    guard,
    handle(async (req, res) => {
      const { appointmentId } = parseInput(z.object({ appointmentId: idField('Цаг захиалга') }), req.body);
      const visit = await service.startVisit(deps.db, deps.clock.now(), currentStaff(req), appointmentId);
      res.status(201).json({ visit });
    }),
  );

  r.post(
    '/visits/:id/finish',
    guard,
    handle(async (req, res) => {
      const { note } = parseInput(z.object({ note: noteField.optional() }), req.body ?? {});
      res.json(await service.finishVisit(deps.db, deps.clock.now(), currentStaff(req), paramId(req), note));
    }),
  );

  r.patch(
    '/visits/:id/note',
    guard,
    handle(async (req, res) => {
      const { note } = parseInput(z.object({ note: noteField }), req.body);
      res.json({ visit: await service.updateNote(deps.db, currentStaff(req), paramId(req), note) });
    }),
  );
  return r;
}
