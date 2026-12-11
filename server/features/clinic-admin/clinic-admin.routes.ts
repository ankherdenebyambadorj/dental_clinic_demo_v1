import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { writeAudit } from '../../lib/audit';
import { handle } from '../../lib/http';
import { parseInput } from '../../lib/validate';
import { BRANDING_BUCKET } from '../../storage/storage';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import { singleImage, storeImage } from '../files/image-upload';
import { getSettings, updateSettings, type SettingsRow } from '../settings/settings.repository';

export const clinicSchema = z
  .object({
    name: z
      .string({ message: 'Эмнэлгийн нэрээ оруулна уу.' })
      .trim()
      .min(2, { message: 'Эмнэлгийн нэр 2-60 тэмдэгт байна.' })
      .max(60, { message: 'Эмнэлгийн нэр 2-60 тэмдэгт байна.' }),
    phone: z
      .string({ message: 'Ресепшний утсаа оруулна уу.' })
      .trim()
      .regex(/^[0-9]{8}$/, { message: 'Утасны дугаар 8 оронтой тоо байна. Дахин оруулна уу.' }),
    address: z.string().trim().max(300, { message: 'Хаяг 300 тэмдэгтээс хэтрэхгүй.' }).default(''),
    siteUrl: z
      .string()
      .trim()
      .max(300)
      .regex(/^(https:\/\/[^\s/]+\.[^\s]+)?$/, {
        message: 'Вэб сайтын хаяг https://-ээр эхэлнэ. Жишээ: https://clinic.mn',
      })
      .default(''),
  })
  .strict();

/** Admin-only clinic details: name, reception phone, address, website and logo. */
export function clinicAdminRoutes(deps: AppDeps, onChange: () => void): Router {
  const r = Router();
  const guard = requireStaff('settings.manage');
  const view = (s: SettingsRow) => ({
    name: s.clinicName,
    phone: s.clinicPhone,
    address: s.clinicAddress,
    siteUrl: s.clinicSiteUrl,
    logoUrl: s.clinicLogo ? deps.storage.publicUrl(BRANDING_BUCKET, s.clinicLogo) : null,
  });

  r.get(
    '/admin/clinic',
    guard,
    handle(async (_req, res) => void res.json({ clinic: view(await getSettings(deps.db)) })),
  );

  r.put(
    '/admin/clinic',
    guard,
    handle(async (req, res) => {
      const input = parseInput(clinicSchema, req.body);
      const actor = currentStaff(req);
      const saved = await deps.db.transaction(async (tx) => {
        const before = await getSettings(tx);
        const row = await updateSettings(tx, {
          clinicName: input.name,
          clinicPhone: input.phone,
          clinicAddress: input.address,
          clinicSiteUrl: input.siteUrl,
          updatedAt: new Date(),
          updatedBy: actor.id,
        });
        const changed = (['clinicName', 'clinicPhone', 'clinicAddress', 'clinicSiteUrl'] as const).filter(
          (k) => before[k] !== row[k],
        );
        await writeAudit(tx, { kind: 'staff', id: actor.id }, 'clinic.update', 'settings', null, { fields: changed });
        return row;
      });
      onChange();
      res.json({ clinic: view(saved) });
    }),
  );

  r.post(
    '/admin/clinic/logo',
    guard,
    singleImage,
    handle(async (req, res) => {
      const actor = currentStaff(req);
      const path = await storeImage(deps.storage, 'logo', req.file);
      const saved = await deps.db.transaction(async (tx) => {
        const row = await updateSettings(tx, { clinicLogo: path, updatedAt: new Date(), updatedBy: actor.id });
        await writeAudit(tx, { kind: 'staff', id: actor.id }, 'clinic.logo_set', 'settings', null, {
          sizeBytes: req.file?.size ?? 0,
        });
        return row;
      });
      onChange();
      res.json({ clinic: view(saved) });
    }),
  );

  r.post(
    '/admin/clinic/logo/remove',
    guard,
    handle(async (req, res) => {
      const actor = currentStaff(req);
      const saved = await deps.db.transaction(async (tx) => {
        const row = await updateSettings(tx, { clinicLogo: '', updatedAt: new Date(), updatedBy: actor.id });
        await writeAudit(tx, { kind: 'staff', id: actor.id }, 'clinic.logo_remove', 'settings', null);
        return row;
      });
      onChange();
      res.json({ clinic: view(saved) });
    }),
  );
  return r;
}
