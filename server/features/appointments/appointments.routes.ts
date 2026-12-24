import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { dateField, dateTimeField, idField, reasonField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as service from './appointments.service';
import { dayAvailability } from './availability.service';
import { doctorCalendar } from './calendar.service';
import { freeRoomsFor, seatPatient } from './seat.service';

const createSchema = z.object({
  patientId: idField('Үйлчлүүлэгч'),
  doctorId: idField('Эмч'),
  roomId: idField('Өрөө').optional(),
  serviceId: idField('Үйлчилгээ'),
  startsAt: dateTimeField,
});

const availabilitySchema = z.object({
  date: dateField,
  serviceId: idField('Үйлчилгээ'),
  doctorId: idField('Эмч'),
  patientId: idField('Үйлчлүүлэгч').optional(),
  exceptAppointmentId: idField('Цаг захиалга').optional(),
});

const moveSchema = z.object({
  startsAt: dateTimeField,
  reason: reasonField,
  doctorId: idField('Эмч').optional(),
  roomId: idField('Өрөө').optional(),
});

const calendarSchema = z.object({
  from: dateField,
  days: z.coerce
    .number({ message: 'Хоногийн тоо буруу байна.' })
    .int()
    .min(1, 'Дор хаяж 1 хоног.')
    .max(42, 'Хамгийн ихдээ 42 хоног.'),
  doctorId: idField('Эмч').optional(),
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

  // The «Захиалга» schedule: day, week or month of doctors' hours and appointments.
  r.get(
    '/appointments/calendar',
    requireStaff('appointments.view'),
    handle(async (req, res) => {
      const q = parseInput(calendarSchema, req.query);
      res.json(await doctorCalendar(deps.db, currentStaff(req), q.from, q.days, q.doctorId));
    }),
  );

  r.get(
    '/appointments/availability',
    requireStaff('appointments.manage'),
    handle(async (req, res) => {
      res.json(await dayAvailability(deps.db, now(), parseInput(availabilitySchema, req.query)));
    }),
  );

  r.get(
    '/appointments/:id/free-rooms',
    requireStaff('appointments.view'),
    handle(async (req, res) => {
      res.json({ rooms: await freeRoomsFor(deps.db, currentStaff(req), paramId(req)) });
    }),
  );

  r.post(
    '/appointments/:id/seat',
    requireStaff('visits.seat'),
    handle(async (req, res) => {
      const { roomId } = parseInput(z.object({ roomId: idField('Өрөө').optional() }), req.body ?? {});
      const visit = await seatPatient(deps.db, now(), currentStaff(req), paramId(req), roomId);
      res.status(201).json({ visit });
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
      requireStaff('appointments.flow'),
      handle(async (req, res) => {
        const appointment = await service.changeStatus(deps.db, now(), currentStaff(req), paramId(req), action);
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
