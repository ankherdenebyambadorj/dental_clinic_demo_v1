import { eq } from 'drizzle-orm';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { patients } from '../../db/schema';
import { AppError, badRequest, notFound } from '../../lib/errors';
import { handle, paramId } from '../../lib/http';
import { idField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { BRANDING_BUCKET } from '../../storage/storage';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as images from './site-images.service';
import * as results from './site-results.service';

const uploader = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: images.MAX_SITE_UPLOAD_BYTES, files: 1 },
});

function siteUpload(req: Request, res: Response, next: NextFunction): void {
  uploader.single('file')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError(413, 'file_too_large', 'Зураг 8MB-аас ихгүй байна. Жижиг зураг сонгоно уу.'));
    }
    if (err) return next(badRequest('upload_failed', 'Зураг илгээхэд алдаа гарлаа. Дахин оролдоно уу.'));
    next();
  });
}

const kindSchema = z.object({
  kind: z.enum(['gallery', 'app'], { message: 'Зургийн төрөл буруу байна.' }),
});
const captionSchema = z.object({
  caption: z.string().trim().max(80, { message: 'Тайлбар 80 тэмдэгтээс хэтрэхгүй.' }).default(''),
});
const resultSchema = z.object({
  beforeFileId: idField('"Өмнө" зураг'),
  afterFileId: idField('"Дараа" зураг'),
  title: z
    .string({ message: 'Гарчиг оруулна уу.' })
    .trim()
    .min(2, { message: 'Гарчиг 2-80 тэмдэгт байна.' })
    .max(80, { message: 'Гарчиг 2-80 тэмдэгт байна.' }),
});
const reasonSchema = z.object({
  reason: z
    .string({ message: 'Шалтгаанаа бичнэ үү.' })
    .trim()
    .min(2, { message: 'Шалтгаанаа бичнэ үү.' })
    .max(300, { message: 'Шалтгаан 300 тэмдэгтээс хэтрэхгүй.' }),
});

/** Website photos (admin), patient photo consent (reception, admin) and the public media list. */
export function siteRoutes(deps: AppDeps): Router {
  const r = Router();
  const admin = requireStaff('site.manage');
  const imageDto = (row: Parameters<typeof images.toSiteImageDto>[1]) => images.toSiteImageDto(deps.storage, row);
  const resultUrls = (row: { beforePath: string; afterPath: string }) => ({
    beforeUrl: deps.storage.publicUrl(BRANDING_BUCKET, row.beforePath),
    afterUrl: deps.storage.publicUrl(BRANDING_BUCKET, row.afterPath),
  });

  r.get(
    '/public/site-media',
    handle(async (_req, res) => {
      const all = await images.listSiteImages(deps.db);
      const shown = await results.visibleResults(deps.db);
      res.set('Cache-Control', 'public, max-age=60');
      res.json({
        gallery: all.filter((i) => i.kind === 'gallery').map(imageDto),
        app: all.filter((i) => i.kind === 'app').map(imageDto),
        // Never the patient: only the title and the public copies.
        results: shown.map((x) => ({ id: x.id, title: x.title, ...resultUrls(x) })),
      });
    }),
  );

  r.get(
    '/admin/site-media',
    admin,
    handle(async (_req, res) => {
      const all = await images.listSiteImages(deps.db);
      const shown = await results.visibleResults(deps.db);
      res.json({
        gallery: all.filter((i) => i.kind === 'gallery').map(imageDto),
        app: all.filter((i) => i.kind === 'app').map(imageDto),
        results: shown.map((x) => ({ id: x.id, title: x.title, patientId: x.patientId, ...resultUrls(x) })),
        limits: images.SITE_IMAGE_LIMITS,
      });
    }),
  );

  r.post(
    '/admin/site-images',
    admin,
    siteUpload,
    handle(async (req, res) => {
      const { kind } = parseInput(kindSchema, req.query);
      const { caption } = parseInput(captionSchema, req.body ?? {});
      const row = await images.addSiteImage(deps.db, deps.storage, currentStaff(req), kind, req.file, caption);
      res.status(201).json({ image: imageDto(row) });
    }),
  );

  r.post(
    '/admin/site-images/:id/remove',
    admin,
    handle(async (req, res) => {
      const row = await images.removeSiteImage(deps.db, currentStaff(req), paramId(req));
      res.json({ image: imageDto(row) });
    }),
  );

  r.post(
    '/admin/site-results',
    admin,
    handle(async (req, res) => {
      const input = parseInput(resultSchema, req.body);
      const row = await results.publishResult(deps.db, deps.storage, currentStaff(req), input);
      res.status(201).json({ result: { id: row.id, title: row.title, ...resultUrls(row) } });
    }),
  );

  r.post(
    '/admin/site-results/:id/remove',
    admin,
    handle(async (req, res) => {
      const { reason } = parseInput(reasonSchema, req.body);
      const row = await results.removeResult(deps.db, currentStaff(req), paramId(req), reason);
      res.json({ result: { id: row.id } });
    }),
  );

  const patientExists = async (id: string) => {
    const [row] = await deps.db.select({ id: patients.id }).from(patients).where(eq(patients.id, id));
    if (!row) throw notFound('Өвчтөн олдсонгүй. Хуудсаа шинэчилнэ үү.');
  };

  r.get(
    '/patients/:id/photo-consent',
    requireStaff('patients.view'),
    handle(async (req, res) => {
      const row = await results.activeConsent(deps.db, paramId(req));
      res.json({ consent: row ? { givenAt: row.givenAt } : null });
    }),
  );

  r.post(
    '/patients/:id/photo-consent',
    requireStaff('patients.manage'),
    handle(async (req, res) => {
      await patientExists(paramId(req));
      const row = await results.giveConsent(deps.db, currentStaff(req), paramId(req));
      res.status(201).json({ consent: { givenAt: row.givenAt } });
    }),
  );

  r.post(
    '/patients/:id/photo-consent/withdraw',
    requireStaff('patients.manage'),
    handle(async (req, res) => {
      await results.withdrawConsent(deps.db, currentStaff(req), paramId(req));
      res.json({ consent: null });
    }),
  );
  return r;
}
