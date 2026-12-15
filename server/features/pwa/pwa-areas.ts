/**
 * An installable part of the system: the patient app (/app) and the doctor app (/doctor)
 * share the same manifest builder, icons and offline service worker.
 */
export interface PwaArea {
  /** Path prefix, start URL, scope and manifest id, e.g. "/app". */
  path: string;
  /** Added to the clinic name, e.g. " Эмч". */
  nameSuffix?: string;
  /** A fixed short name; without it the first 12 characters of the clinic name. */
  shortName?: string;
  /** Shown by the install prompt under the name. */
  description: string;
  themeColor: string;
  backgroundColor: string;
  /** Shows appointment reminders sent by web push (patient app only). */
  push?: boolean;
}

export const PATIENT_AREA: PwaArea = {
  path: '/app',
  description: 'Цаг захиалга, эмчилгээ, төлбөрөө харах',
  themeColor: '#0ea5e9',
  backgroundColor: '#0ea5e9',
  push: true,
};

export const DOCTOR_AREA: PwaArea = {
  path: '/doctor',
  nameSuffix: ' Эмч',
  shortName: 'Эмч',
  description: 'Өнөөдрийн өвчтөн, хуваарь, үзлэг',
  themeColor: '#0ea5e9',
  backgroundColor: '#0ea5e9',
};

export const PWA_AREAS: PwaArea[] = [PATIENT_AREA, DOCTOR_AREA];
export const ICON_SIZES = [192, 512] as const;
export type IconSize = (typeof ICON_SIZES)[number];
export const SHORT_NAME_LENGTH = 12;
