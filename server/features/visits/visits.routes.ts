import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { idField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as service from './visits.service';

const noteField = z.string({ message: 'Тэмдэглэл буруу байна.' }).max(10_000, { message: 'Тэмдэглэл хэт урт байна.' });
const adviceField = z.string({ message: 'Зөвлөгөө буруу байна.' }).max(10_000, { message: 'Зөвлөгөө хэт урт байна.' });
/** The internal note (staff only) and the advice (shown to the patient) are saved apart. */
const notesSchema = z.object({ note: noteField.optional(), advice: adviceField.optional() });

export function visitRoutes(deps: AppDeps): Router {
  const r = Router();
  const guard = requireStaff('visits.work');

  r.post(
    '/visits',
    requireStaff('visits.run'),
    handle(async (req, res) => {
      const { appointmentId } = parseInput(z.object({ appointmentId: idField('Цаг захиалга') }), req.body);
      const visit = await service.startVisit(deps.db, deps.clock.now(), currentStaff(req), appointmentId);
      res.status(201).json({ visit });
    }),
  );

  r.get(
    '/visits/:id',
    guard,
    handle(async (req, res) => {
      res.json(await service.openVisit(deps.db, currentStaff(req), paramId(req)));
    }),
  );

  r.post(
    '/visits/:id/finish',
    requireStaff('visits.run'),
    handle(async (req, res) => {
      const notes = parseInput(notesSchema, req.body ?? {});
      res.json(await service.finishVisit(deps.db, deps.clock.now(), currentStaff(req), paramId(req), notes));
    }),
  );

  r.patch(
    '/visits/:id/note',
    guard,
    handle(async (req, res) => {
      const notes = parseInput(
        notesSchema.refine((n) => n.note !== undefined || n.advice !== undefined, {
          message: 'Тэмдэглэл эсвэл зөвлөгөөгөө бичнэ үү.',
        }),
        req.body,
      );
      res.json({ visit: await service.updateNotes(deps.db, currentStaff(req), paramId(req), notes) });
    }),
  );
  return r;
}
