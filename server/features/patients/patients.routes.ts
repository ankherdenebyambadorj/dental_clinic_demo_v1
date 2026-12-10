import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { dateField, nameField, phoneField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import { assertCanSeePatient } from './patients.access';
import { isFdiTooth } from './fdi';
import * as repo from './patients.repository';
import * as service from './patients.service';

const createSchema = z.object({ fullName: nameField, phone: phoneField, birthDate: dateField.nullish() });

const toothSchema = z.object({
  tooth: z.number().refine(isFdiTooth, { message: 'Шүдний дугаар FDI системээр (11-48, 51-85) байна.' }),
  condition: z.string().trim().min(1, { message: 'Шүдний төлөвийг бичнэ үү.' }).max(200),
  surface: z.string().trim().max(20).optional(),
  note: z.string().max(2000).optional(),
  visitId: z.uuid().optional(),
});

export function patientRoutes(deps: AppDeps): Router {
  const r = Router();

  r.get(
    '/patients',
    requireStaff('patients.view'),
    handle(async (req, res) => {
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
      res.json({ patients: await service.search(deps.db, currentStaff(req), q) });
    }),
  );

  r.post(
    '/patients',
    requireStaff('patients.manage'),
    handle(async (req, res) => {
      const patient = await service.create(deps.db, currentStaff(req), parseInput(createSchema, req.body));
      res.status(201).json({ patient });
    }),
  );

  r.get(
    '/patients/:id',
    requireStaff('patients.view'),
    handle(async (req, res) => {
      res.json({ patient: await assertCanSeePatient(deps.db, currentStaff(req), paramId(req)) });
    }),
  );

  r.get(
    '/patients/:id/teeth',
    requireStaff('patients.view'),
    handle(async (req, res) => {
      const id = paramId(req);
      await assertCanSeePatient(deps.db, currentStaff(req), id);
      res.json({ teeth: await repo.listTeeth(deps.db, id) });
    }),
  );

  r.post(
    '/patients/:id/teeth',
    requireStaff('teeth.write'),
    handle(async (req, res) => {
      const input = parseInput(toothSchema, req.body);
      const record = await service.addTooth(deps.db, currentStaff(req), paramId(req), input);
      res.status(201).json({ record });
    }),
  );

  return r;
}
