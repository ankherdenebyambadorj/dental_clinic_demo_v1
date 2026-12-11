import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { BRANDING_BUCKET, type FileStorage } from '../../storage/storage';
import type { IconSize } from './pwa-areas';

/** The default app icon when the clinic has not uploaded a logo: a white tooth on the app gradient. */
export const DEFAULT_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="#0ea5e9"/><stop offset="1" stop-color="#2dd4bf"/></linearGradient></defs>
<rect width="512" height="512" fill="url(#g)"/>
<path fill="#fff" d="M186 120c-50 0-82 38-82 92 0 44 16 76 29 112 13 38 17 92 43 92 29 0 29-62 51-93 11-16 47-16 58 0 22 31 22 93 51 93 26 0 30-54 43-92 13-36 29-68 29-112 0-54-32-92-82-92-34 0-52 18-70 18s-36-18-70-18z"/>
</svg>`;

/** Changes when the logo changes, so installed apps and browsers fetch the new icon. */
export function iconVersion(logoPath: string): string {
  return createHash('sha256')
    .update(logoPath || 'default')
    .digest('hex')
    .slice(0, 10);
}

export async function renderDefaultIcon(size: IconSize): Promise<Buffer> {
  return sharp(Buffer.from(DEFAULT_ICON_SVG)).resize(size, size).png().toBuffer();
}

/** The uploaded logo, centred on white and resized to a square PNG. */
export async function renderLogoIcon(logo: Uint8Array, size: IconSize): Promise<Buffer> {
  return sharp(logo)
    .resize(size, size, { fit: 'contain', background: '#ffffff' })
    .flatten({ background: '#ffffff' })
    .png()
    .toBuffer();
}

/** Icons are made once per logo and size and kept in memory. */
export function createIconService(storage: FileStorage) {
  const cache = new Map<string, Buffer>();
  return async (logoPath: string, size: IconSize): Promise<Buffer> => {
    const key = `${logoPath}:${size}`;
    const hit = cache.get(key);
    if (hit) return hit;
    let icon: Buffer;
    if (!logoPath) {
      icon = await renderDefaultIcon(size);
    } else {
      try {
        icon = await renderLogoIcon(await storage.download(BRANDING_BUCKET, logoPath), size);
      } catch {
        // Missing or unreadable logo: show the tooth now, try the logo again on the next request.
        console.warn('[pwa] logo icon failed; using the default icon');
        return renderDefaultIcon(size);
      }
    }
    cache.set(key, icon);
    return icon;
  };
}
