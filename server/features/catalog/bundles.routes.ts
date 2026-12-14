import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { idField, nameField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as bundles from './bundles.service';

const priceField = z
  .number({ message: 'Багцын үнийг тоогоор оруулна уу.' })
  .int({ message: 'Үнэ бүхэл төгрөг байна.' })
  .min(0, { message: 'Үнэ 0-ээс бага байж болохгүй.' })
  .max(100_000_000, { message: 'Үнэ хэт их байна.' });
const serviceIdsField = z
  .array(idField('Үйлчилгээ'))
  .max(30, { message: 'Багцад 30-аас олон үйлчилгээ байж болохгүй.' });
const createSchema = z.object({ name: nameField, price: priceField, serviceIds: serviceIdsField }).strict();
const patchSchema = z
  .object({ name: nameField, price: priceField, active: z.boolean(), serviceIds: serviceIdsField })
  .partial()
  .strict();
const invoiceSchema = z.object({ patientId: idField('Өвчтөн'), bundleId: idField('Багц') }).strict();

/** Service bundles: admin sets them up; reception and admin sell them as one invoice. */
export function bundleRoutes(deps: AppDeps): Router {
  const r = Router();
  r.get(
    '/bundles',
    requireStaff('catalog.view'),
    handle(async (_req, res) => void res.json({ bundles: await bundles.listBundles(deps.db) })),
  );
  r.post(
    '/bundles',
    requireStaff('prices.manage'),
    handle(async (req, res) => {
      const input = parseInput(createSchema, req.body);
      res.status(201).json({ bundle: await bundles.createBundle(deps.db, currentStaff(req), input) });
    }),
  );
  r.patch(
    '/bundles/:id',
    requireStaff('prices.manage'),
    handle(async (req, res) => {
      const input = parseInput(patchSchema, req.body);
      res.json({ bundle: await bundles.updateBundle(deps.db, currentStaff(req), paramId(req), input) });
    }),
  );
  r.post(
    '/invoices/bundle',
    requireStaff('payments.create'),
    handle(async (req, res) => {
      const input = parseInput(invoiceSchema, req.body);
      res.status(201).json({ invoice: await bundles.invoiceBundle(deps.db, currentStaff(req), input) });
    }),
  );
  return r;
}
