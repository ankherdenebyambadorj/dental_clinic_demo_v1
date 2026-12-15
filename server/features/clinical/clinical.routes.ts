import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import { noteTemplate, setMyTemplate } from './note-templates.service';
import * as rx from './prescriptions.service';

const templateSchema = z.object({
  text: z.string({ message: 'Загвараа бичнэ үү.' }).trim().max(4000, { message: 'Загвар 4000 тэмдэгтээс хэтрэхгүй.' }),
});
const line = (label: string, max: number, required?: string) => {
  const base = z
    .string({ message: `${label} буруу байна.` })
    .trim()
    .max(max, { message: `${label} ${max} тэмдэгтээс хэтрэхгүй.` });
  return required ? base.min(1, { message: required }) : base.default('');
};
const prescriptionSchema = z.object({
  items: z
    .array(
      z.object({
        drug: line('Эмийн нэр', 200, 'Эмийн нэрээ бичнэ үү.'),
        dose: line('Тун', 200),
        instructions: line('Хэрэглэх заавар', 500),
      }),
      { message: 'Эмээ нэмнэ үү.' },
    )
    .min(1, { message: 'Дор хаяж нэг эм нэмнэ үү.' })
    .max(20, { message: 'Нэг жорд 20 хүртэл эм бичнэ.' }),
  note: line('Тайлбар', 1000),
});
const voidSchema = z.object({
  reason: z
    .string({ message: 'Хүчингүй болгох шалтгаанаа бичнэ үү.' })
    .trim()
    .min(1, { message: 'Хүчингүй болгох шалтгаанаа бичнэ үү.' })
    .max(300, { message: 'Шалтгаан 300 тэмдэгтээс хэтрэхгүй.' }),
});

/** Step 3D: note templates per service and printed prescriptions (doctor and admin). */
export function clinicalRoutes(deps: AppDeps): Router {
  const r = Router();
  const guard = requireStaff('visits.work');
  const now = () => deps.clock.now();

  r.get(
    '/note-templates/:id',
    guard,
    handle(async (req, res) => {
      res.json(await noteTemplate(deps.db, currentStaff(req).id, paramId(req)));
    }),
  );
  r.put(
    '/note-templates/:id',
    guard,
    handle(async (req, res) => {
      const { text } = parseInput(templateSchema, req.body);
      res.json(await setMyTemplate(deps.db, currentStaff(req), paramId(req), text, now()));
    }),
  );

  r.get(
    '/visits/:id/prescriptions',
    guard,
    handle(async (req, res) => {
      res.json({ prescriptions: await rx.listPrescriptions(deps.db, currentStaff(req), paramId(req)) });
    }),
  );
  r.post(
    '/visits/:id/prescriptions',
    guard,
    handle(async (req, res) => {
      const input = parseInput(prescriptionSchema, req.body);
      const prescription = await rx.createPrescription(deps.db, currentStaff(req), paramId(req), input, now());
      res.status(201).json({ prescription });
    }),
  );
  r.post(
    '/prescriptions/:id/void',
    guard,
    handle(async (req, res) => {
      const { reason } = parseInput(voidSchema, req.body);
      res.json({ prescription: await rx.voidPrescription(deps.db, currentStaff(req), paramId(req), reason, now()) });
    }),
  );
  r.get(
    '/prescriptions/:id/pdf',
    guard,
    handle(async (req, res) => {
      const pdf = await rx.prescriptionPdf(deps.db, deps.storage, currentStaff(req), paramId(req));
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="jor.pdf"');
      res.setHeader('Cache-Control', 'no-store');
      res.send(pdf);
    }),
  );
  return r;
}
