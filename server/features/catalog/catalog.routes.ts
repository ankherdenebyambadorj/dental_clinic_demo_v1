import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { parseInput } from '../../lib/validate';
import { can } from '../../auth/permissions';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as service from './catalog.service';

const nameField = z
  .string({ message: 'Нэрээ оруулна уу.' })
  .trim()
  .min(1, { message: 'Нэрээ оруулна уу.' })
  .max(120, { message: 'Нэр 120 тэмдэгтээс хэтрэхгүй.' });
const serviceFields = {
  name: nameField,
  minutes: z
    .number({ message: 'Үргэлжлэх хугацааг минутаар оруулна уу.' })
    .int({ message: 'Минутыг бүхэл тоогоор оруулна уу.' })
    .min(5, { message: 'Үргэлжлэх хугацаа 5-480 минут байна.' })
    .max(480, { message: 'Үргэлжлэх хугацаа 5-480 минут байна.' }),
  price: z
    .number({ message: 'Үнээ тоогоор оруулна уу.' })
    .int({ message: 'Үнэ бүхэл төгрөг байна.' })
    .min(0, { message: 'Үнэ 0-ээс бага байж болохгүй.' })
    .max(100_000_000, { message: 'Үнэ хэт их байна.' }),
};
const serviceCreateSchema = z.object(serviceFields).strict();
const servicePatchSchema = z
  .object({ ...serviceFields, active: z.boolean() })
  .partial()
  .strict();

export function catalogRoutes(deps: AppDeps): Router {
  const r = Router();

  r.get(
    '/services',
    requireStaff('catalog.view'),
    handle(async (req, res) => {
      const rows = await service.listServices(deps.db);
      // Cost and margin are business figures: only whoever sets prices sees them.
      if (can(currentStaff(req).role, 'prices.manage')) return void res.json({ services: rows });
      res.json({ services: rows.map(({ materialCost: _cost, margin: _margin, ...rest }) => rest) });
    }),
  );
  r.get(
    '/rooms',
    requireStaff('catalog.view'),
    handle(async (_q, res) => void res.json({ rooms: await service.listRooms(deps.db) })),
  );
  r.post(
    '/services',
    requireStaff('prices.manage'),
    handle(async (req, res) => {
      const input = parseInput(serviceCreateSchema, req.body);
      res.status(201).json({ service: await service.createService(deps.db, currentStaff(req), input) });
    }),
  );

  r.patch(
    '/services/:id',
    requireStaff('prices.manage'),
    handle(async (req, res) => {
      const input = parseInput(servicePatchSchema, req.body);
      res.json({ service: await service.updateService(deps.db, currentStaff(req), paramId(req), input) });
    }),
  );

  r.get(
    '/services/:id/price-history',
    requireStaff('prices.manage'),
    handle(async (req, res) => void res.json({ history: await service.priceHistory(deps.db, paramId(req)) })),
  );

  r.post(
    '/rooms/:id/ready',
    requireStaff('rooms.manage'),
    handle(async (req, res) => {
      res.json({ room: await service.markRoomReady(deps.db, currentStaff(req), paramId(req)) });
    }),
  );
  return r;
}
