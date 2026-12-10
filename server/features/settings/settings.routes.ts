import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { writeAudit } from '../../lib/audit';
import { badRequest } from '../../lib/errors';
import { handle } from '../../lib/http';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import { getSettings, updateSettings } from './settings.repository';

const int = (min: number, max: number, label: string) =>
  z
    .number()
    .int()
    .min(min, { message: `${label} ${min}-${max} байна.` })
    .max(max, { message: `${label} ${min}-${max} байна.` });

const settingsSchema = z
  .object({
    clinicName: z.string().trim().max(120),
    clinicPhone: z
      .string()
      .trim()
      .regex(/^([0-9]{8})?$/, { message: 'Утасны дугаар 8 оронтой тоо байна.' }),
    clinicAddress: z.string().trim().max(300),
    clinicSiteUrl: z
      .string()
      .trim()
      .regex(/^(https:\/\/\S+)?$/, { message: 'Вэб сайтын хаяг https://-ээр эхэлнэ.' }),
    clinicLogo: z
      .string()
      .trim()
      .max(300)
      .regex(/^[^\s]*$/, { message: 'Логоны замд хоосон зай байж болохгүй.' }),
    freeHours: int(1, 720, 'Чөлөөтэй цуцлах цаг'),
    lockHours: int(0, 719, 'Түгжих цаг'),
    maxMoves: int(0, 20, 'Шилжүүлэх дээд тоо'),
    noShowLimit: int(1, 50, 'Ирээгүй тооны хязгаар'),
    noShowWindowDays: int(1, 365, 'Хоногийн хүрээ'),
    reminderLeadMinutes: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(30)], {
      message: 'Сануулах хугацаа 5, 10, 15 эсвэл 30 минут байна.',
    }),
  })
  .partial()
  .strict();

export function settingsRoutes(deps: AppDeps, onChange: () => void): Router {
  const r = Router();
  const guard = requireStaff('settings.manage');

  r.get(
    '/settings',
    guard,
    handle(async (_req, res) => void res.json({ settings: await getSettings(deps.db) })),
  );

  r.patch(
    '/settings',
    guard,
    handle(async (req, res) => {
      const input = parseInput(settingsSchema, req.body);
      const actor = currentStaff(req);
      const saved = await deps.db.transaction(async (tx) => {
        const current = await getSettings(tx);
        const next = { ...current, ...input };
        if (next.lockHours >= next.freeHours) {
          throw badRequest('invalid_hours', 'Түгжих цаг чөлөөтэй цуцлах цагаас бага байна.');
        }
        const row = await updateSettings(tx, { ...input, updatedAt: new Date(), updatedBy: actor.id });
        await writeAudit(tx, { kind: 'staff', id: actor.id }, 'settings.update', 'settings', null, {
          fields: Object.keys(input),
        });
        return row;
      });
      onChange();
      res.json({ settings: saved });
    }),
  );
  return r;
}
