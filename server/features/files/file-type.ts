import type { FileMimeType } from '../../db/schema';

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const SIGNED_URL_SECONDS = 5 * 60;
export const PATIENT_FILES_BUCKET = 'patient-files';

const SIGNATURES: { mime: FileMimeType; bytes: number[] }[] = [
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { mime: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // "%PDF-"
];

/** Detects the real file type from its first bytes; the name and browser type are ignored. */
export function detectFileType(data: Uint8Array): FileMimeType | null {
  const match = SIGNATURES.find((s) => s.bytes.every((b, i) => data[i] === b));
  return match?.mime ?? null;
}

export const EXTENSIONS: Record<FileMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
};
