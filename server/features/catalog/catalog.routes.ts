import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { idField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as service from './catalog.service';

const nameField = z
  .string({ message: 'Нэрээ оруулна уу.' })
  .trim()
  .min(1, { message: 'Нэрээ оруулна уу.' })
  .max(120, { message: 'Нэр 120 тэмдэгтээс хэтрэхгүй.' });
const qty = z
  .number({ message: 'Тоо хэмжээг тоогоор оруулна уу.' })
  .min(0, { message: 'Тоо хэмжээ 0-ээс бага байж болохгүй.' })
  .max(1_000_000, { message: 'Тоо хэмжээ хэт их байна.' });
const positiveQty = z
  .number({ message: 'Тоо хэмжээг тоогоор оруулна уу.' })
  .positive({ message: 'Тоо хэмжээ 0-ээс их байна.' })
  .max(100_000, { message: 'Тоо хэмжээ хэт их байна.' });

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
  materials: z.array(z.object({ materialId: idField('Материал'), qty: positiveQty })).max(30),
};
const serviceCreateSchema = z.object({ ...serviceFields, materials: serviceFields.materials.optional() }).strict();
const servicePatchSchema = z
  .object({ ...serviceFields, active: z.boolean() })
  .partial()
  .strict();

const unitField = z
  .string({ message: 'Хэмжих нэгжээ оруулна уу.' })
  .trim()
  .min(1, { message: 'Хэмжих нэгжээ оруулна уу.' })
  .max(20);
const materialCreateSchema = z.object({ name: nameField, unit: unitField, minQty: qty }).strict();
const materialPatchSchema = z
  .object({ name: nameField, unit: unitField, qty, minQty: qty, active: z.boolean() })
  .partial()
  .strict();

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
    requireStaff('catalog.view'),
    handle(async (_q, res) => void res.json({ materials: await service.listMaterials(deps.db) })),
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

  r.post(
    '/materials',
    requireStaff('stock.manage'),
    handle(async (req, res) => {
      const input = parseInput(materialCreateSchema, req.body);
      res.status(201).json({ material: await service.createMaterial(deps.db, currentStaff(req), input) });
    }),
  );

  r.patch(
    '/materials/:id',
    requireStaff('stock.manage'),
    handle(async (req, res) => {
      const input = parseInput(materialPatchSchema, req.body);
      res.json({ material: await service.updateMaterial(deps.db, currentStaff(req), paramId(req), input) });
    }),
  );

  r.post(
    '/materials/:id/receipts',
    requireStaff('stock.manage'),
    handle(async (req, res) => {
      const { qty: amount } = parseInput(z.object({ qty: positiveQty }), req.body);
      res.status(201).json({ material: await service.receiveStock(deps.db, currentStaff(req), paramId(req), amount) });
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
