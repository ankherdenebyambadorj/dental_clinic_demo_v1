import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { clientIp, handle } from '../../lib/http';
import { dateField, dateTimeField, idField, phoneField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { CLINIC_CACHE_SECONDS, type createClinicInfo } from '../clinic/clinic.service';
import * as booking from './booking.service';
import { hitRateLimit } from './rate-limit';

const publicNameField = z
  .string({ message: 'Нэрээ оруулна уу.' })
  .trim()
  .min(2, { message: 'Нэр хамгийн багадаа 2 тэмдэгт байна. Нэрээ бүтэн бичнэ үү.' })
  .max(120, { message: 'Нэр 120 тэмдэгтээс хэтрэхгүй.' });

const slotQuerySchema = z.object({
  branchId: idField('Салбар'),
  serviceId: idField('Үйлчилгээ'),
  doctorId: idField('Эмч').optional(),
  date: dateField,
});

const bookingSchema = z.object({
  branchId: idField('Салбар'),
  serviceId: idField('Үйлчилгээ'),
  doctorId: idField('Эмч').nullish(),
  startsAt: dateTimeField,
  fullName: publicNameField,
  phone: phoneField,
});

/** No sign-in needed for anything here. */
export function publicRoutes(deps: AppDeps, clinic: ReturnType<typeof createClinicInfo>): Router {
  const r = Router();

  r.get(
    '/clinic',
    handle(async (_req, res) => {
      res.set('Cache-Control', `public, max-age=${CLINIC_CACHE_SECONDS}`);
      res.json(await clinic.get());
    }),
  );

  r.get('/auth-config', (_req, res) => {
    res.json(deps.publicAuth);
  });

  r.get(
    '/booking-options',
    handle(async (_req, res) => {
      res.json(await booking.bookingOptions(deps.db, deps.storage));
    }),
  );

  r.get(
    '/free-slots',
    handle(async (req, res) => {
      const query = parseInput(slotQuerySchema, req.query);
      res.set('Cache-Control', 'no-store');
      res.json({ slots: await booking.freeSlots(deps.db, deps.clock.now(), query) });
    }),
  );

  r.post(
    '/bookings',
    handle(async (req, res) => {
      const now = deps.clock.now();
      const { perIp, perPhone, windowMinutes } = deps.bookingLimits;
      await hitRateLimit(deps.db, now, 'booking_ip', clientIp(req), perIp, windowMinutes);
      const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone.replace(/\D/g, '') : '';
      if (rawPhone) await hitRateLimit(deps.db, now, 'booking_phone', rawPhone, perPhone, windowMinutes);

      const input = parseInput(bookingSchema, req.body);
      const appointment = await booking.bookOnline(deps.db, now, input);
      res
        .status(201)
        .json({ appointment: { id: appointment.id, status: appointment.status, startsAt: appointment.startsAt } });
    }),
  );
  return r;
}
