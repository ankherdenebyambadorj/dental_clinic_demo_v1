import { ICON_SIZES, SHORT_NAME_LENGTH, type PwaArea } from './pwa-areas';

/** First 12 characters (not bytes: Cyrillic letters count as one). */
export function shortName(name: string): string {
  return Array.from(name.trim()).slice(0, SHORT_NAME_LENGTH).join('').trim();
}

/**
 * The web app manifest built from the clinic details. An installed app keeps the
 * name it was installed with; a new clinic name shows after it is installed again.
 */
export function buildManifest(clinicName: string, area: PwaArea, iconVersion: string) {
  return {
    id: area.path,
    name: `${clinicName}${area.nameSuffix ?? ''}`,
    short_name: area.shortName ?? shortName(clinicName),
    description: area.description,
    lang: 'mn',
    start_url: area.path,
    scope: area.path,
    display: 'standalone',
    orientation: 'portrait',
    theme_color: area.themeColor,
    background_color: area.backgroundColor,
    icons: ICON_SIZES.map((size) => ({
      src: `${area.path}/icons/${size}.png?v=${iconVersion}`,
      sizes: `${size}x${size}`,
      type: 'image/png',
      purpose: 'any',
    })),
  };
}
