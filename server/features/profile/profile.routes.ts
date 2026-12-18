import { and, asc, eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { staff } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { forbidden, notFound } from '../../lib/errors';
import { handle, paramId } from '../../lib/http';
import { optionalPhoneField, weekHoursField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { BRANDING_BUCKET, type FileStorage } from '../../storage/storage';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import { singleImage, storeImage } from '../files/image-upload';

const profileSchema = z
  .object({
    fullName: z.string().trim().min(1, { message: 'Нэрээ оруулна уу.' }).max(120),
    phone: optionalPhoneField,
    // Shown on the website doctor card once filled in.
    qualifications: z.string().trim().max(300, { message: 'Мэргэшил 300 тэмдэгтээс хэтрэхгүй.' }),
    experienceYears: z
      .number({ message: 'Туршлагын жилийг тоогоор оруулна уу.' })
      .int({ message: 'Туршлагын жил бүхэл тоо байна.' })
      .min(0, { message: 'Туршлага 0-70 жил байна.' })
      .max(70, { message: 'Туршлага 0-70 жил байна.' })
      .nullable(),
  })
  .partial()
  .strict();

const workHoursSchema = z
  .object({
    workHours: weekHoursField.refine((hours) => Object.keys(hours).length > 0, {
      message: 'Ажилладаг дор хаяж нэг өдрөө сонгоно уу.',
    }),
  })
  .strict();

export const photoUrl = (storage: FileStorage, path: string | null) =>
  path ? storage.publicUrl(BRANDING_BUCKET, path) : null;

/** Own profile for every staff member; photos of others for the admin. */
export function profileRoutes(deps: AppDeps): Router {
  const r = Router();

  r.get(
    '/staff-directory',
    requireStaff(),
    handle(async (_req, res) => {
      const rows = await deps.db.select().from(staff).where(eq(staff.active, true)).orderBy(asc(staff.fullName));
      res.json({
        staff: rows.map((s) => ({
          id: s.id,
          fullName: s.fullName,
          role: s.role,
          branchId: s.branchId,
          photoUrl: photoUrl(deps.storage, s.photoPath),
          workHours: s.workHours,
        })),
      });
    }),
  );

  r.patch(
    '/me/profile',
    requireStaff(),
    handle(async (req, res) => {
      const input = parseInput(profileSchema, req.body);
      const me = currentStaff(req);
      const [row] = await deps.db
        .update(staff)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(staff.id, me.id))
        .returning();
      await writeAudit(deps.db, { kind: 'staff', id: me.id }, 'staff.profile_update', 'staff', me.id, {
        fields: Object.keys(input),
      });
      res.json({
        staff: {
          id: row.id,
          fullName: row.fullName,
          phone: row.phone,
          qualifications: row.qualifications,
          experienceYears: row.experienceYears,
        },
      });
    }),
  );

  // Own weekly work days and hours (admin, reception). Doctors' hours change online booking,
  // so only the admin sets them (Тохиргоо → Эмчийн хуваарь).
  r.put(
    '/me/work-hours',
    requireStaff(),
    handle(async (req, res) => {
      const me = currentStaff(req);
      if (me.role === 'doctor') {
        throw forbidden('doctor_hours_by_admin', 'Эмчийн ажлын цагийг админ тохируулна. Админд хандана уу.');
      }
      const { workHours } = parseInput(workHoursSchema, req.body);
      await deps.db.update(staff).set({ workHours, updatedAt: new Date() }).where(eq(staff.id, me.id));
      await writeAudit(deps.db, { kind: 'staff', id: me.id }, 'staff.work_hours_set', 'staff', me.id, {
        days: Object.keys(workHours),
      });
      res.json({ workHours });
    }),
  );

  const setPhoto = async (actorId: string, staffId: string, file: Express.Multer.File | undefined) => {
    const [target] = await deps.db
      .select()
      .from(staff)
      .where(and(eq(staff.id, staffId)));
    if (!target) throw notFound('Ажилтан олдсонгүй.');
    const path = await storeImage(deps.storage, 'staff', file);
    await deps.db.update(staff).set({ photoPath: path, updatedAt: new Date() }).where(eq(staff.id, staffId));
    await writeAudit(deps.db, { kind: 'staff', id: actorId }, 'staff.photo_set', 'staff', staffId);
    return photoUrl(deps.storage, path);
  };

  r.post(
    '/me/photo',
    requireStaff(),
    singleImage,
    handle(async (req, res) => {
      const me = currentStaff(req);
      res.json({ photoUrl: await setPhoto(me.id, me.id, req.file) });
    }),
  );

  r.post(
    '/team/staff/:id/photo',
    requireStaff('team.manage'),
    singleImage,
    handle(async (req, res) => {
      res.json({ photoUrl: await setPhoto(currentStaff(req).id, paramId(req), req.file) });
    }),
  );
  return r;
}
