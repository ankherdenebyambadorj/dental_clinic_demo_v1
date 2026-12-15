import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { AppError, badRequest, notFound } from '../../lib/errors';
import { handle, paramId } from '../../lib/http';
import { idField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import { getSettings } from '../settings/settings.repository';
import { MAX_FILE_BYTES } from './file-type';
import * as service from './files.service';
import * as links from './upload-links.service';

const uploadFieldsSchema = z.object({ visitId: idField('Үзлэг').optional() });
const modeSchema = z.enum(['view', 'download'], { message: 'mode нь view эсвэл download байна.' });

const uploader = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES, files: 1 } });

/** Accepts one multipart field "file" and turns multer errors into Mongolian ones. */
function singleFile(req: Request, res: Response, next: NextFunction): void {
  uploader.single('file')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError(413, 'file_too_large', 'Файл 20MB-аас ихгүй байна. Жижиг файл сонгоно уу.'));
    }
    if (err) return next(badRequest('upload_failed', 'Файл илгээхэд алдаа гарлаа. Дахин оролдоно уу.'));
    next();
  });
}

export function fileRoutes(deps: AppDeps): Router {
  const r = Router();

  r.post(
    '/patients/:id/files',
    requireStaff('files.upload'),
    singleFile,
    handle(async (req, res) => {
      if (!req.file) throw badRequest('file_missing', 'Оруулах файлаа сонгоно уу.');
      const { visitId } = parseInput(uploadFieldsSchema, req.body ?? {});
      const row = await service.upload(
        deps.db,
        deps.storage,
        currentStaff(req),
        paramId(req),
        req.file,
        visitId ?? null,
      );
      res.status(201).json({ file: service.toFileDto(row) });
    }),
  );

  r.get(
    '/patients/:id/files',
    requireStaff('files.view'),
    handle(async (req, res) => {
      const rows = await service.listForStaff(deps.db, currentStaff(req), paramId(req));
      const { dicomEnabled } = await getSettings(deps.db);
      res.json({ files: rows.map(service.toFileDto), dicomEnabled });
    }),
  );

  r.get(
    '/files/:id/link',
    requireStaff('files.view'),
    handle(async (req, res) => {
      const mode = parseInput(modeSchema, req.query.mode ?? 'view');
      res.json(await service.linkForStaff(deps.db, deps.storage, currentStaff(req), paramId(req), mode));
    }),
  );

  r.get(
    '/visits/:id/files/open',
    requireStaff('files.view'),
    handle(async (req, res) => {
      res.json({ files: await service.openVisitFiles(deps.db, deps.storage, currentStaff(req), paramId(req)) });
    }),
  );

  r.patch(
    '/files/:id/share',
    requireStaff('files.share'),
    handle(async (req, res) => {
      const { shared } = parseInput(
        z.object({ shared: z.boolean({ message: 'shared нь true/false байна.' }) }),
        req.body,
      );
      const row = await service.share(deps.db, currentStaff(req), paramId(req), shared);
      res.json({ file: service.toFileDto(row) });
    }),
  );
  r.patch(
    '/files/:id/kind',
    requireStaff('files.share'),
    handle(async (req, res) => {
      const { kind } = parseInput(
        z.object({ kind: z.enum(['before', 'after'], { message: 'Зөвхөн "өмнө" эсвэл "дараа".' }).nullable() }),
        req.body,
      );
      const row = await service.setPhotoKind(deps.db, currentStaff(req), paramId(req), kind);
      res.json({ file: service.toFileDto(row) });
    }),
  );

  r.post(
    '/patients/:id/upload-links',
    requireStaff('files.upload'),
    handle(async (req, res) => {
      const { visitId } = parseInput(uploadFieldsSchema, req.body ?? {});
      const link = await links.createUploadLink(deps.db, deps.clock.now(), currentStaff(req), paramId(req), visitId ?? null);
      res.status(201).json(link);
    }),
  );

  r.get(
    '/upload-links/:token',
    requireStaff('files.upload'),
    handle(async (req, res) => {
      const { link, patientName } = await links.useUploadLink(deps.db, deps.clock.now(), currentStaff(req), tokenParam(req));
      res.json({ patientName, expiresAt: link.expiresAt });
    }),
  );

  r.post(
    '/upload-links/:token/files',
    requireStaff('files.upload'),
    singleFile,
    handle(async (req, res) => {
      const actor = currentStaff(req);
      const { link } = await links.useUploadLink(deps.db, deps.clock.now(), actor, tokenParam(req));
      if (!req.file) throw badRequest('file_missing', 'Оруулах зургаа сонгоно уу.');
      const row = await service.upload(deps.db, deps.storage, actor, link.patientId, req.file, link.visitId);
      res.status(201).json({ file: service.toFileDto(row) });
    }),
  );
  return r;
}

/** Tokens are 43 base64url characters; anything else is simply not found. */
function tokenParam(req: Request): string {
  const token = req.params.token;
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw notFound('Холбоос олдсонгүй.');
  return token;
}

export { modeSchema };
