import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { idField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import { isFdiTooth } from '../patients/fdi';
import * as service from './treatment.service';

const planSchema = z.object({
  patientId: idField('Үйлчлүүлэгч'),
  title: z.string().trim().min(1, { message: 'Төлөвлөгөөний нэрээ бичнэ үү.' }).max(200),
});
const stepSchema = z
  .object({
    serviceId: idField('Үйлчилгээ').optional(),
    tooth: z.number().refine(isFdiTooth, { message: 'Шүдний дугаар FDI системээр (11-48, 51-85) байна.' }).optional(),
    note: z.string().max(1000).optional(),
    price: z.number().int({ message: 'Үнэ бүхэл төгрөг байна.' }).min(0).optional(),
  })
  .strict();

export function treatmentRoutes(deps: AppDeps): Router {
  const r = Router();
  const write = requireStaff('plans.write');

  r.get(
    '/treatment-plans',
    requireStaff('plans.view'),
    handle(async (req, res) => {
      const status = parseInput(z.enum(['active', 'done', 'cancelled']).default('active'), req.query.status);
      const patientId = req.query.patientId ? parseInput(z.uuid(), req.query.patientId) : undefined;
      res.json({ plans: await service.listPlans(deps.db, currentStaff(req), status, patientId) });
    }),
  );
  r.post(
    '/treatment-plans',
    write,
    handle(async (req, res) => {
      const plan = await service.createPlan(deps.db, currentStaff(req), parseInput(planSchema, req.body));
      res.status(201).json({ plan });
    }),
  );
  r.post(
    '/treatment-plans/:id/steps',
    write,
    handle(async (req, res) => {
      const step = await service.addStep(deps.db, currentStaff(req), paramId(req), parseInput(stepSchema, req.body));
      res.status(201).json({ step });
    }),
  );
  for (const status of ['done', 'cancelled'] as const) {
    r.post(
      `/treatment-plans/:id/${status === 'done' ? 'finish' : 'cancel'}`,
      write,
      handle(async (req, res) => {
        res.json({ plan: await service.setPlanStatus(deps.db, currentStaff(req), paramId(req), status) });
      }),
    );
  }
  r.patch(
    '/treatment-steps/:id',
    write,
    handle(async (req, res) => {
      const { status } = parseInput(z.object({ status: z.enum(['planned', 'done', 'cancelled']) }), req.body);
      res.json({ step: await service.setStepStatus(deps.db, currentStaff(req), paramId(req), status) });
    }),
  );
  r.get(
    '/treatment-plans/:id/pdf',
    requireStaff('plans.view'),
    handle(async (req, res) => {
      const pdf = await service.planPdf(deps.db, deps.clock.now(), currentStaff(req), paramId(req));
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="emchilgeenii-tuluvluguu.pdf"');
      res.setHeader('Cache-Control', 'no-store');
      res.send(pdf);
    }),
  );
  r.get(
    '/visits',
    requireStaff('plans.view'),
    handle(async (req, res) => {
      const since = new Date(deps.clock.now().getTime() - 90 * 24 * 3_600_000);
      res.json({ visits: await service.finishedVisits(deps.db, currentStaff(req), since) });
    }),
  );
  return r;
}
