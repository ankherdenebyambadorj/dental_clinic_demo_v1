import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { dateField, nameField, phoneField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import { assertCanSeePatient } from './patients.access';
import { isFdiTooth } from './fdi';
import { isPossibleDuplicate } from './duplicates';
import * as repo from './patients.repository';
import * as service from './patients.service';
import * as summary from './summary.service';

const allergyField = z.string().trim().max(500, { message: 'Харшлын мэдээлэл 500 тэмдэгтээс хэтрэхгүй.' });
const createSchema = z.object({
  fullName: nameField,
  phone: phoneField,
  birthDate: dateField.nullish(),
  allergy: allergyField.optional(),
  confirmDuplicate: z.boolean().optional(),
});
const similarSchema = z.object({
  fullName: z.string().trim().max(120).default(''),
  phone: z.string().trim().max(8).default(''),
});
const nextNoteSchema = z.object({
  text: z.string().trim().max(2000, { message: 'Тэмдэглэл 2000 тэмдэгтээс хэтрэхгүй.' }),
});
const patchSchema = z
  .object({ fullName: nameField, phone: phoneField, birthDate: dateField.nullable(), allergy: allergyField })
  .partial()
  .strict();
const filterSchema = z.enum(['all', 'today', 'balance'], { message: 'Шүүлтүүр буруу байна.' }).default('all');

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
      const filter = parseInput(filterSchema, req.query.filter);
      res.json({ patients: await service.search(deps.db, currentStaff(req), deps.clock.now(), q, filter) });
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
    '/patients/similar',
    requireStaff('patients.manage'),
    handle(async (req, res) => {
      const input = parseInput(similarSchema, req.query);
      const rows = await service.findSimilar(deps.db, input);
      res.json({ patients: rows.filter((p) => isPossibleDuplicate(input, p)) });
    }),
  );

  r.get(
    '/patients/:id/last-booking',
    requireStaff('patients.view'),
    handle(async (req, res) => {
      res.json({ last: await service.lastBooking(deps.db, currentStaff(req), paramId(req)) });
    }),
  );

  r.get(
    '/patients/:id',
    requireStaff('patients.view'),
    handle(async (req, res) => {
      res.json({ patient: await assertCanSeePatient(deps.db, currentStaff(req), paramId(req)) });
    }),
  );

  r.patch(
    '/patients/:id',
    requireStaff('patients.view'),
    handle(async (req, res) => {
      const input = parseInput(patchSchema, req.body);
      res.json({ patient: await service.update(deps.db, currentStaff(req), paramId(req), input) });
    }),
  );

  r.get(
    '/patients/:id/history',
    requireStaff('patients.view'),
    handle(async (req, res) => {
      res.json(await service.history(deps.db, currentStaff(req), paramId(req)));
    }),
  );

  r.get(
    '/patients/:id/teeth',
    requireStaff('patients.view'),
    handle(async (req, res) => {
      const id = paramId(req);
      await assertCanSeePatient(deps.db, currentStaff(req), id);
      const [teeth, planned] = await Promise.all([repo.listTeeth(deps.db, id), summary.plannedTeeth(deps.db, id)]);
      res.json({ teeth, planned });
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

  r.get(
    '/patients/:id/summary',
    requireStaff('patients.view'),
    handle(async (req, res) => {
      res.json(await summary.patientSummary(deps.db, currentStaff(req), paramId(req)));
    }),
  );

  r.put(
    '/patients/:id/next-doctor-note',
    requireStaff('visits.work'),
    handle(async (req, res) => {
      const { text } = parseInput(nextNoteSchema, req.body);
      res.json({
        note: await summary.setNextDoctorNote(deps.db, deps.clock.now(), currentStaff(req), paramId(req), text),
      });
    }),
  );

  return r;
}
