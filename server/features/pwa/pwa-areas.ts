/**
 * An installable part of the system. The patient app is /app; the doctor app (/doctor)
 * adds its own entry here and gets the same manifest, icons and offline service worker.
 */
export interface PwaArea {
  /** Path prefix, start URL, scope and manifest id, e.g. "/app". */
  path: string;
  /** Shown by the install prompt under the name. */
  description: string;
  themeColor: string;
  backgroundColor: string;
}

export const PATIENT_AREA: PwaArea = {
  path: '/app',
  description: 'Цаг захиалга, эмчилгээ, төлбөрөө харах',
  themeColor: '#0ea5e9',
  backgroundColor: '#0ea5e9',
};

export const PWA_AREAS: PwaArea[] = [PATIENT_AREA];
export const ICON_SIZES = [192, 512] as const;
export type IconSize = (typeof ICON_SIZES)[number];
export const SHORT_NAME_LENGTH = 12;
