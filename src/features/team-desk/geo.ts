/** The browser's location for attendance. Sent to the server once to decide inside/outside; never kept. */

export type Fix = { latitude: number; longitude: number; accuracy: number };

/** The part of navigator.geolocation used here, so tests pass a fake. */
export interface GeoSource {
  getCurrentPosition(
    ok: (p: { coords: { latitude: number; longitude: number; accuracy: number } }) => void,
    fail?: (e: { code: number }) => void,
    options?: { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number },
  ): void;
}

/** A location problem; its message is shown to the user as is. */
export class GeoError extends Error {}

export const GEO_MESSAGES = {
  denied:
    'Байршлын зөвшөөрөл өгөөгүй тул ирц бүртгэгдсэнгүй. Хөтчийн тохиргооноос энэ сайтад байршлыг зөвшөөрөөд дахин оролдоно уу.',
  unavailable: 'Байршил тодорхойлж чадсангүй. Wi-Fi эсвэл GPS-ээ асаагаад дахин оролдоно уу.',
  timeout: 'Байршил тогтоох хугацаа дууслаа. Дахин оролдоно уу.',
  unsupported: 'Энэ хөтөч байршил тодорхойлдоггүй тул ирц бүртгэх боломжгүй. Өөр хөтөч ашиглана уу.',
} as const;

const browserGeo = (): GeoSource | undefined =>
  typeof navigator !== 'undefined' && 'geolocation' in navigator ? navigator.geolocation : undefined;

export function readFix(source: GeoSource | undefined = browserGeo()): Promise<Fix> {
  return new Promise((resolve, reject) => {
    if (!source) return reject(new GeoError(GEO_MESSAGES.unsupported));
    source.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy }),
      (e) =>
        reject(
          new GeoError(
            e.code === 1 ? GEO_MESSAGES.denied : e.code === 3 ? GEO_MESSAGES.timeout : GEO_MESSAGES.unavailable,
          ),
        ),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  });
}
