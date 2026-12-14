import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { writeAudit } from '../../lib/audit';
import { badRequest } from '../../lib/errors';
import { handle, paramId } from '../../lib/http';
import { dateField, weekHoursField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import { cancelRuleChange, getSettingsAt, ruleOverview, scheduleRuleChange } from './rule-changes.service';
import { getSettings, updateSettings } from './settings.repository';

const int = (min: number, max: number, label: string) =>
  z
    .number()
    .int()
    .min(min, { message: `${label} ${min}-${max} байна.` })
    .max(max, { message: `${label} ${min}-${max} байна.` });

const httpsUrl = (label: string) =>
  z
    .string()
    .trim()
    .max(300)
    .regex(/^(https:\/\/\S+)?$/, { message: `${label} хаяг https://-ээр эхэлнэ.` });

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
    refundApprovalEnabled: z.boolean({ message: 'Хоёр админы батламжийг асаах эсвэл унтраана уу.' }),
    refundApprovalThreshold: int(0, 100_000_000, 'Батламж шаардах дүн'),
    facebookUrl: httpsUrl('Facebook'),
    instagramUrl: httpsUrl('Instagram'),
    googleReviewUrl: httpsUrl('Google review'),
    messengerUrl: z
      .string()
      .trim()
      .regex(/^(https:\/\/m\.me\/[A-Za-z0-9._-]+\/?)?$/, {
        message: 'Messenger холбоос https://m.me/хуудасны-нэр хэлбэртэй байна.',
      }),
    latitude: z
      .number({ message: 'Өргөрөгийг тоогоор оруулна уу.' })
      .min(-90, { message: 'Өргөрөг -90-ээс 90 хооронд байна.' })
      .max(90, { message: 'Өргөрөг -90-ээс 90 хооронд байна.' })
      .nullable(),
    longitude: z
      .number({ message: 'Уртрагийг тоогоор оруулна уу.' })
      .min(-180, { message: 'Уртраг -180-аас 180 хооронд байна.' })
      .max(180, { message: 'Уртраг -180-аас 180 хооронд байна.' })
      .nullable(),
    englishEnabled: z.boolean({ message: 'Англи хувилбарыг асаах эсвэл унтраана уу.' }),
    googleReviewsEnabled: z.boolean({ message: 'Google сэтгэгдлийг асаах эсвэл унтраана уу.' }),
    clinicNameEn: z.string().trim().max(120, { message: 'Англи нэр 120 тэмдэгтээс хэтрэхгүй.' }),
    clinicAddressEn: z.string().trim().max(300, { message: 'Англи хаяг 300 тэмдэгтээс хэтрэхгүй.' }),
    openingHours: weekHoursField,
    qpayEnabled: z.boolean({ message: 'QPay-г асаах эсвэл унтраана уу.' }),
    smsEnabled: z.boolean({ message: 'SMS сануулгыг асаах эсвэл унтраана уу.' }),
    smsTemplate: z
      .string()
      .trim()
      .min(10, { message: 'SMS-ийн загвар 10-300 тэмдэгт байна.' })
      .max(300, { message: 'SMS-ийн загвар 10-300 тэмдэгт байна.' }),
    smsSendTime: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, {
      message: 'Илгээх цагийг ЦЦ:ММ хэлбэрээр бичнэ үү (жишээ нь 10:00).',
    }),
    smsPrice: int(0, 10_000, 'Нэг SMS-ийн үнэ'),
    pushEnabled: z.boolean({ message: 'Аппын мэдэгдлийг асаах эсвэл унтраана уу.' }),
    codeSignInEnabled: z.boolean({ message: 'Кодоор нэвтрэхийг асаах эсвэл унтраана уу.' }),
    dicomEnabled: z.boolean({ message: 'DICOM харагчийг асаах эсвэл унтраана уу.' }),
    pushLeadMinutes: int(15, 1440, 'Мэдэгдэл илгээх хугацаа (минут)'),
    reminderLeadMinutes: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(30)], {
      message: 'Сануулах хугацаа 5, 10, 15 эсвэл 30 минут байна.',
    }),
  })
  .partial()
  .strict()
  .refine((s) => (s.latitude === undefined) === (s.longitude === undefined), {
    message: 'Өргөрөг, уртрагийг хамт оруулна уу.',
  })
  .refine((s) => (s.latitude === null) === (s.longitude === null), {
    message: 'Өргөрөг, уртрагийг хамт оруулна уу.',
  });

const ruleChangeSchema = z
  .object({
    effectiveFrom: dateField,
    freeHours: int(1, 720, 'Чөлөөтэй цуцлах цаг'),
    lockHours: int(0, 719, 'Түгжих цаг'),
    maxMoves: int(0, 20, 'Шилжүүлэх дээд тоо'),
    noShowLimit: int(1, 50, 'Ирээгүй тооны хязгаар'),
    noShowWindowDays: int(1, 365, 'Хоногийн хүрээ'),
  })
  .strict()
  .refine((r) => r.lockHours < r.freeHours, {
    message: 'Түгжих цаг чөлөөтэй цуцлах цагаас бага байна.',
  });

export function settingsRoutes(deps: AppDeps, onChange: () => void): Router {
  const r = Router();
  const guard = requireStaff('settings.manage');

  r.get(
    '/settings',
    guard,
    handle(async (_req, res) => void res.json({ settings: await getSettingsAt(deps.db, deps.clock.now()) })),
  );

  r.get(
    '/booking-rules',
    guard,
    handle(async (_req, res) => void res.json(await ruleOverview(deps.db, deps.clock.now()))),
  );

  r.post(
    '/booking-rules',
    guard,
    handle(async (req, res) => {
      const input = parseInput(ruleChangeSchema, req.body);
      const change = await scheduleRuleChange(deps.db, deps.clock.now(), currentStaff(req), input);
      onChange();
      res.status(201).json({ change });
    }),
  );

  r.delete(
    '/booking-rules/:id',
    guard,
    handle(async (req, res) => {
      res.json({ change: await cancelRuleChange(deps.db, deps.clock.now(), currentStaff(req), paramId(req)) });
    }),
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
