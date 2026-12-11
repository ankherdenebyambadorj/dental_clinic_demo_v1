/** Images for the clinic logo and staff photos. SVG is never accepted (it can carry scripts). */
export type ImageMimeType = 'image/png' | 'image/jpeg' | 'image/webp';

export const MAX_IMAGE_BYTES = 1024 * 1024;

export const IMAGE_EXTENSIONS: Record<ImageMimeType, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

const startsWith = (data: Uint8Array, bytes: number[], offset = 0) => bytes.every((b, i) => data[offset + i] === b);

/** Reads the real type from the first bytes; the file name and browser type are ignored. */
export function detectImageType(data: Uint8Array): ImageMimeType | null {
  if (startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(data, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  // "RIFF" <size> "WEBP"
  if (startsWith(data, [0x52, 0x49, 0x46, 0x46]) && startsWith(data, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  return null;
}
