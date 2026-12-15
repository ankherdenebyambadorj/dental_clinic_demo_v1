import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { idField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as codes from './link-codes.service';
import * as signIn from './sign-in-codes.service';
import * as service from './patient-links.service';

export function patientLinkRoutes(deps: AppDeps): Router {
  const r = Router();
  const guard = requireStaff('patientLinks.review');

  r.get(
    '/patient-links',
    guard,
    handle(async (req, res) => {
      const status = parseInput(z.enum(['pending', 'linked', 'rejected']).default('pending'), req.query.status);
      res.json({ accounts: await service.listByStatus(deps.db, status) });
    }),
  );

  r.post(
    '/patients/:id/link-code',
    guard,
    handle(async (req, res) => {
      res.status(201).json(await codes.createLinkCode(deps.db, deps.clock.now(), currentStaff(req), paramId(req)));
    }),
  );

  r.post(
    '/patients/:id/sign-in-code',
    guard,
    handle(async (req, res) => {
      res.status(201).json(await signIn.createSignInCode(deps.db, deps.clock.now(), currentStaff(req), paramId(req)));
    }),
  );

  r.post(
    '/patient-links/:id/confirm',
    guard,
    handle(async (req, res) => {
      const { patientId } = parseInput(z.object({ patientId: idField('Үйлчлүүлэгч') }), req.body);
      const account = await service.review(deps.db, deps.clock.now(), currentStaff(req), paramId(req), {
        kind: 'confirm',
        patientId,
      });
      res.json({ account });
    }),
  );

  r.post(
    '/patient-links/:id/reject',
    guard,
    handle(async (req, res) => {
      const account = await service.review(deps.db, deps.clock.now(), currentStaff(req), paramId(req), {
        kind: 'reject',
      });
      res.json({ account });
    }),
  );
  return r;
}
