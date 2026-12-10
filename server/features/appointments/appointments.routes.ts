import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { dateField, dateTimeField, idField, reasonField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as service from './appointments.service';

const createSchema = z.object({
  patientId: idField('Үйлчлүүлэгч'),
  doctorId: idField('Эмч'),
  roomId: idField('Өрөө'),
  serviceId: idField('Үйлчилгээ'),
  startsAt: dateTimeField,
});

const moveSchema = z.object({
  startsAt: dateTimeField,
  reason: reasonField,
  doctorId: idField('Эмч').optional(),
  roomId: idField('Өрөө').optional(),
});

export function appointmentRoutes(deps: AppDeps): Router {
  const r = Router();
  const now = () => deps.clock.now();

  r.get(
    '/appointments',
    requireStaff('appointments.view'),
    handle(async (req, res) => {
      const date = parseInput(dateField, req.query.date);
      res.json({ appointments: await service.listForDay(deps.db, currentStaff(req), date) });
    }),
  );

  r.post(
    '/appointments',
    requireStaff('appointments.manage'),
    handle(async (req, res) => {
      const input = parseInput(createSchema, req.body);
      const appointment = await service.createByStaff(deps.db, now(), currentStaff(req), input);
      res.status(201).json({ appointment });
    }),
  );

  for (const action of ['confirm', 'arrive'] as const) {
    r.post(
      `/appointments/:id/${action}`,
      requireStaff('appointments.manage'),
      handle(async (req, res) => {
        const appointment = await service.changeStatus(deps.db, currentStaff(req), paramId(req), action);
        res.json({ appointment });
      }),
    );
  }

  r.post(
    '/appointments/:id/no-show',
    requireStaff('appointments.manage'),
    handle(async (req, res) => {
      res.json({ appointment: await service.markNoShow(deps.db, now(), currentStaff(req), paramId(req)) });
    }),
  );

  r.post(
    '/appointments/:id/cancel',
    requireStaff('appointments.manage'),
    handle(async (req, res) => {
      const { reason } = parseInput(z.object({ reason: reasonField }), req.body);
      const appointment = await service.cancelByStaff(deps.db, now(), currentStaff(req), paramId(req), reason);
      res.json({ appointment });
    }),
  );

  r.post(
    '/appointments/:id/move',
    requireStaff('appointments.manage'),
    handle(async (req, res) => {
      const input = parseInput(moveSchema, req.body);
      const appointment = await service.moveByStaff(deps.db, now(), currentStaff(req), paramId(req), input);
      res.json({ appointment });
    }),
  );

  return r;
}
