import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { dateField, idField, optionalPhoneField, weekHoursField } from '../../lib/schemas';
import { zonedParts } from '../../lib/time';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as service from './team.service';

const roleField = z.enum(['admin', 'reception', 'doctor'], {
  message: 'Үүрэг нь admin, reception эсвэл doctor байна.',
});
const timeField = z
  .string()
  .regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, { message: 'Цагийг HH:MM хэлбэрээр оруулна уу.' });

const inviteSchema = z.object({
  email: z.email({ message: 'Google и-мэйл хаягаа зөв оруулна уу.' }).transform((e) => e.trim().toLowerCase()),
  role: roleField,
  branchId: idField('Салбар').nullish(),
  fullName: z.string().trim().max(120).optional(),
});

const staffPatchSchema = z.object({
  active: z.boolean().optional(),
  role: roleField.optional(),
  branchId: idField('Салбар').nullish(),
  fullName: z.string().trim().max(120).optional(),
  phone: optionalPhoneField.optional(),
});

const daySchema = z.object({
  isDayOff: z.boolean({ message: 'isDayOff нь true/false байна.' }),
  startTime: timeField.nullish(),
  endTime: timeField.nullish(),
  note: z.string().max(500).optional(),
});

export function teamRoutes(deps: AppDeps): Router {
  const r = Router();
  const guard = requireStaff('team.manage');

  r.get(
    '/team',
    guard,
    handle(async (_req, res) => void res.json(await service.listTeam(deps.db))),
  );

  r.post(
    '/team/invites',
    guard,
    handle(async (req, res) => {
      const invite = await service.createInvite(deps.db, currentStaff(req), parseInput(inviteSchema, req.body));
      res.status(201).json({ invite });
    }),
  );

  r.post(
    '/team/invites/:id/revoke',
    guard,
    handle(async (req, res) => {
      res.json({ invite: await service.revokeInvite(deps.db, deps.clock.now(), currentStaff(req), paramId(req)) });
    }),
  );

  r.patch(
    '/team/staff/:id',
    guard,
    handle(async (req, res) => {
      const input = parseInput(staffPatchSchema, req.body);
      const row = await service.updateStaff(deps.db, currentStaff(req), paramId(req), input);
      const sessionsRevoked =
        input.active === undefined ? undefined : await service.syncSessions(deps.sessions, row, input.active);
      res.json({ staff: row, sessionsRevoked });
    }),
  );

  r.post(
    '/team/staff/:id/deactivate',
    guard,
    handle(async (req, res) => {
      const result = await service.deactivateStaff(deps.db, deps.clock.now(), currentStaff(req), paramId(req));
      res.json({ ...result, sessionsRevoked: await service.syncSessions(deps.sessions, result.staff, false) });
    }),
  );

  r.put(
    '/team/doctors/:id/schedule/:date',
    guard,
    handle(async (req, res) => {
      const date = parseInput(dateField, req.params.date);
      const input = parseInput(daySchema, req.body);
      res.json({ schedule: await service.setDoctorDay(deps.db, currentStaff(req), paramId(req), date, input) });
    }),
  );
  r.put(
    '/team/doctors/:id/hours',
    guard,
    handle(async (req, res) => {
      const { workHours } = parseInput(z.object({ workHours: weekHoursField }), req.body);
      res.json({ workHours: await service.setDoctorHours(deps.db, currentStaff(req), paramId(req), workHours) });
    }),
  );

  r.get(
    '/team/doctors/:id/schedule',
    requireStaff('appointments.view'),
    handle(async (req, res) => {
      const today = zonedParts(deps.clock.now()).date;
      res.json(await service.doctorSchedule(deps.db, paramId(req), today));
    }),
  );
  return r;
}
