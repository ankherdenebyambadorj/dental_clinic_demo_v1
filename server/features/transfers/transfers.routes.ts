import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { idField, reasonField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as service from './transfers.service';

const requestSchema = z.object({
  appointmentId: idField('Цаг захиалга'),
  toDoctorId: idField('Эмч'),
  reason: reasonField,
});

/** Doctors ask; reception or admin approve or reject. */
export function transferRoutes(deps: AppDeps): Router {
  const r = Router();
  const decide = requireStaff('transfers.decide');

  r.post(
    '/transfer-requests',
    requireStaff('transfers.request'),
    handle(async (req, res) => {
      const input = parseInput(requestSchema, req.body);
      res
        .status(201)
        .json({ request: await service.requestTransfer(deps.db, deps.clock.now(), currentStaff(req), input) });
    }),
  );

  r.get(
    '/transfer-requests',
    decide,
    handle(async (_req, res) => void res.json({ requests: await service.listPending(deps.db) })),
  );

  r.post(
    '/transfer-requests/:id/approve',
    decide,
    handle(async (req, res) => {
      res.json(await service.approve(deps.db, deps.clock.now(), currentStaff(req), paramId(req)));
    }),
  );

  r.post(
    '/transfer-requests/:id/reject',
    decide,
    handle(async (req, res) => {
      const { note } = parseInput(z.object({ note: reasonField }), req.body);
      res.json({ request: await service.reject(deps.db, deps.clock.now(), currentStaff(req), paramId(req), note) });
    }),
  );
  return r;
}
