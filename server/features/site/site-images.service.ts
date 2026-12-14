import { randomUUID } from 'node:crypto';
import { and, asc, eq, isNull } from 'drizzle-orm';
import sharp from 'sharp';
import type { Db, Executor } from '../../db/client';
import { siteImages, type SiteImageKind } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { AppError, badRequest, conflict, notFound } from '../../lib/errors';
import { BRANDING_BUCKET, type FileStorage } from '../../storage/storage';
import { detectImageType } from '../files/image-type';
import type { StaffRow } from '../auth/auth.types';

/** Website photos: large enough for a wide screen, small enough for a cheap phone. */
export const SITE_IMAGE_WIDTH = 1600;
export const SITE_THUMB_WIDTH = 600;
export const MAX_SITE_UPLOAD_BYTES = 8 * 1024 * 1024;
export const SITE_IMAGE_LIMITS: Record<SiteImageKind, number> = { gallery: 24, app: 4 };

const KIND_LIMIT_MESSAGE: Record<SiteImageKind, string> = {
  gallery: `Галерейд ${SITE_IMAGE_LIMITS.gallery} хүртэл зураг байна. Хуучин зургаа хасаад дахин оруулна уу.`,
  app: `Аппын ${SITE_IMAGE_LIMITS.app} хүртэл зураг байна. Хуучин зургаа хасаад дахин оруулна уу.`,
};

/** A WebP copy no wider than `width`; never enlarged. EXIF (location, camera) is dropped. */
export async function resizeToWebp(data: Uint8Array, width: number) {
  const { data: out, info } = await sharp(data)
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer({ resolveWithObject: true });
  return { data: out, width: info.width, height: info.height };
}

export function toSiteImageDto(storage: FileStorage, row: typeof siteImages.$inferSelect) {
  return {
    id: row.id,
    kind: row.kind,
    path: row.path,
    thumbPath: row.thumbPath,
    url: storage.publicUrl(BRANDING_BUCKET, row.path),
    thumbUrl: storage.publicUrl(BRANDING_BUCKET, row.thumbPath),
    width: row.width,
    height: row.height,
    caption: row.caption,
  };
}

export async function listSiteImages(db: Executor, kind?: SiteImageKind) {
  return db
    .select()
    .from(siteImages)
    .where(and(isNull(siteImages.removedAt), kind ? eq(siteImages.kind, kind) : undefined))
    .orderBy(asc(siteImages.createdAt));
}

export async function addSiteImage(
  db: Db,
  storage: FileStorage,
  actor: StaffRow,
  kind: SiteImageKind,
  file: { buffer: Buffer; size: number } | undefined,
  caption: string,
) {
  if (!file) throw badRequest('file_missing', 'Зургаа сонгоно уу.');
  if (file.size > MAX_SITE_UPLOAD_BYTES) {
    throw new AppError(413, 'file_too_large', 'Зураг 8MB-аас ихгүй байна. Жижиг зураг сонгоно уу.');
  }
  if (!detectImageType(file.buffer)) {
    throw badRequest('file_type', 'Зөвхөн PNG, JPG эсвэл WebP зураг оруулна уу.');
  }
  if ((await listSiteImages(db, kind)).length >= SITE_IMAGE_LIMITS[kind]) {
    throw conflict('too_many_images', KIND_LIMIT_MESSAGE[kind]);
  }
  const big = await resizeToWebp(file.buffer, SITE_IMAGE_WIDTH);
  const thumb = await resizeToWebp(file.buffer, SITE_THUMB_WIDTH);
  const id = randomUUID();
  const path = `site/${kind}/${id}.webp`;
  const thumbPath = `site/${kind}/${id}-thumb.webp`;
  await storage.upload(BRANDING_BUCKET, path, big.data, 'image/webp');
  await storage.upload(BRANDING_BUCKET, thumbPath, thumb.data, 'image/webp');
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(siteImages)
      .values({ id, kind, path, thumbPath, width: big.width, height: big.height, caption, createdBy: actor.id })
      .returning();
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'site_image.add', 'site_image', row.id, { kind });
    return row;
  });
}

export async function removeSiteImage(db: Db, actor: StaffRow, id: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(siteImages)
      .set({ removedAt: new Date(), removedBy: actor.id })
      .where(and(eq(siteImages.id, id), isNull(siteImages.removedAt)))
      .returning();
    if (!row) throw notFound('Зураг олдсонгүй. Хуудсаа шинэчилнэ үү.');
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'site_image.remove', 'site_image', row.id, {});
    return row;
  });
}
