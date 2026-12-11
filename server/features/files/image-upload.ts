import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { AppError, badRequest } from '../../lib/errors';
import { BRANDING_BUCKET, type FileStorage } from '../../storage/storage';
import { detectImageType, IMAGE_EXTENSIONS, MAX_IMAGE_BYTES } from './image-type';

const uploader = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } });

export const IMAGE_TOO_LARGE = 'Зураг 1MB-аас ихгүй байна. Жижиг зураг сонгоно уу.';
export const IMAGE_WRONG_TYPE = 'Зөвхөн PNG, JPG эсвэл WebP зураг оруулна уу. SVG болон бусад файл болохгүй.';

/** One multipart field "file", at most 1 MB, with Mongolian errors. */
export function singleImage(req: Request, res: Response, next: NextFunction): void {
  uploader.single('file')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError(413, 'file_too_large', IMAGE_TOO_LARGE));
    }
    if (err) return next(badRequest('upload_failed', 'Зураг илгээхэд алдаа гарлаа. Дахин оролдоно уу.'));
    next();
  });
}

/** Checks the real type and stores the image in the public branding bucket under `folder/`. */
export async function storeImage(storage: FileStorage, folder: string, file: Express.Multer.File | undefined) {
  if (!file) throw badRequest('file_missing', 'Зургаа сонгоно уу.');
  if (file.size > MAX_IMAGE_BYTES) throw new AppError(413, 'file_too_large', IMAGE_TOO_LARGE);
  const mime = detectImageType(file.buffer);
  if (!mime) throw badRequest('file_type', IMAGE_WRONG_TYPE);
  const path = `${folder}/${randomUUID()}.${IMAGE_EXTENSIONS[mime]}`;
  await storage.upload(BRANDING_BUCKET, path, file.buffer, mime);
  return path;
}
