import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { idField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentLinkedPatient, currentStaff, requireLinkedPatient, requireStaff } from '../auth/auth.middleware';
import { modeSchema } from '../files/files.routes';
import * as family from './family.service';
import * as ratings from './ratings.service';

const reasonSchema = z.object({
  reason: z
    .string({ message: 'Цуцлах шалтгаанаа бичнэ үү.' })
    .trim()
    .min(1, { message: 'Цуцлах шалтгаанаа бичнэ үү.' })
    .max(300, { message: 'Шалтгаан 300 тэмдэгтээс хэтрэхгүй.' }),
});
const ratingSchema = z.object({
  stars: z
    .number({ message: '1-5 одоор үнэлнэ үү.' })
    .int({ message: '1-5 одоор үнэлнэ үү.' })
    .min(1, { message: '1-5 одоор үнэлнэ үү.' })
    .max(5, { message: '1-5 одоор үнэлнэ үү.' }),
  comment: z
    .string({ message: 'Сэтгэгдэл буруу байна.' })
    .trim()
    .max(1000, { message: 'Сэтгэгдэл 1000 тэмдэгтээс хэтрэхгүй.' })
    .default(''),
  publish: z.boolean({ message: 'Нийтлэхийг зөвшөөрөх эсэхээ сонгоно уу.' }).default(false),
});
const monthSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Сараа ОООО-СС хэлбэрээр сонгоно уу.' }),
});

/** Step 3E: family links (staff link, parent reads) and ratings after a visit. */
export function familyRoutes(deps: AppDeps): Router {
  const r = Router();
  const now = () => deps.clock.now();
  const manage = requireStaff('patients.manage');

  r.get(
    '/patients/:id/family',
    manage,
    handle(async (req, res) => void res.json(await family.familyOf(deps.db, paramId(req)))),
  );
  r.post(
    '/patients/:id/family',
    manage,
    handle(async (req, res) => {
      const { childId } = parseInput(z.object({ childId: idField('Хүүхэд') }), req.body);
      const link = await family.linkChild(deps.db, currentStaff(req), paramId(req), childId, now());
      res.status(201).json({ link });
    }),
  );
  r.post(
    '/family-links/:id/end',
    manage,
    handle(async (req, res) => {
      const { reason } = parseInput(reasonSchema, req.body);
      res.json({ link: await family.endLink(deps.db, currentStaff(req), paramId(req), reason, now()) });
    }),
  );

  r.get(
    '/me/family',
    requireLinkedPatient,
    handle(async (req, res) => {
      res.json({ children: await family.myChildren(deps.db, currentLinkedPatient(req).patientId) });
    }),
  );
  r.get(
    '/me/family/:id',
    requireLinkedPatient,
    handle(async (req, res) => {
      res.json(await family.childOverview(deps.db, currentLinkedPatient(req).patientId, paramId(req), now()));
    }),
  );
  r.get(
    '/me/family/:id/files/:fileId/link',
    requireLinkedPatient,
    handle(async (req, res) => {
      const mode = parseInput(modeSchema, req.query.mode ?? 'view');
      const fileId = parseInput(idField('Файл'), req.params.fileId);
      res.json(
        await family.childFileLink(deps.db, deps.storage, currentLinkedPatient(req), paramId(req), fileId, mode),
      );
    }),
  );

  r.get(
    '/me/ratings/pending',
    requireLinkedPatient,
    handle(async (req, res) => {
      res.json({ visit: await ratings.pendingRating(deps.db, currentLinkedPatient(req).patientId, now()) });
    }),
  );
  r.post(
    '/me/visits/:id/rating',
    requireLinkedPatient,
    handle(async (req, res) => {
      const input = parseInput(ratingSchema, req.body);
      res.status(201).json(await ratings.rateVisit(deps.db, currentLinkedPatient(req), paramId(req), input, now()));
    }),
  );
  r.get(
    '/ratings',
    requireStaff('reports.view'),
    handle(async (req, res) => {
      const { month } = parseInput(monthSchema, req.query);
      res.json(await ratings.monthRatings(deps.db, month));
    }),
  );
  return r;
}
