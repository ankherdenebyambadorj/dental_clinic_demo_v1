import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as service from './catalog.service';

const serviceSchema = z.object({
  name: z.string().trim().min(1, { message: 'Нэрээ оруулна уу.' }).max(120).optional(),
  minutes: z.number().int().min(5, { message: 'Үргэлжлэх хугацаа 5-480 минут байна.' }).max(480).optional(),
  price: z
    .number()
    .int({ message: 'Үнэ бүхэл төгрөг байна.' })
    .min(0, { message: 'Үнэ 0-ээс бага байж болохгүй.' })
    .optional(),
  active: z.boolean().optional(),
});

const qty = z
  .number({ message: 'Тоо хэмжээг тоогоор оруулна уу.' })
  .min(0, { message: 'Тоо хэмжээ 0-ээс бага байж болохгүй.' });
const materialSchema = z.object({ qty: qty.optional(), minQty: qty.optional() });

export function catalogRoutes(deps: AppDeps): Router {
  const r = Router();

  r.get(
    '/services',
    requireStaff('catalog.view'),
    handle(async (_q, res) => void res.json({ services: await service.listServices(deps.db) })),
  );
  r.get(
    '/rooms',
    requireStaff('catalog.view'),
    handle(async (_q, res) => void res.json({ rooms: await service.listRooms(deps.db) })),
  );
  r.get(
    '/materials',
    requireStaff('stock.manage'),
    handle(async (_q, res) => void res.json({ materials: await service.listMaterials(deps.db) })),
  );

  r.patch(
    '/services/:id',
    requireStaff('prices.manage'),
    handle(async (req, res) => {
      const input = parseInput(serviceSchema, req.body);
      res.json({ service: await service.updateService(deps.db, currentStaff(req), paramId(req), input) });
    }),
  );

  r.patch(
    '/materials/:id',
    requireStaff('stock.manage'),
    handle(async (req, res) => {
      const input = parseInput(materialSchema, req.body);
      res.json({ material: await service.updateMaterial(deps.db, currentStaff(req), paramId(req), input) });
    }),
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
