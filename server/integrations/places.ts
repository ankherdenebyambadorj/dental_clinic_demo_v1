/**
 * Google reviews for the website through the Places API (New), behind a small interface.
 * Off by default: the admin switch `googleReviewsEnabled` and the GOOGLE_PLACES_* keys are both needed.
 */
export interface GoogleReviews {
  rating: number;
  total: number;
  reviews: { author: string; stars: number; text: string; time: string }[];
}

export interface PlacesProvider {
  /** The place's rating and newest reviews, or null when Google cannot be reached. */
  reviews(): Promise<GoogleReviews | null>;
}

export const PLACES_SECRETS = ['GOOGLE_PLACES_API_KEY', 'GOOGLE_PLACE_ID'] as const;
const CACHE_MS = 6 * 60 * 60 * 1000;
const TIMEOUT_MS = 5000;

/** Development and tests: fixed fake reviews, no network. */
export class FakePlacesProvider implements PlacesProvider {
  constructor(private readonly value: GoogleReviews | null) {}
  async reviews(): Promise<GoogleReviews | null> {
    return this.value;
  }
}

type PlaceResponse = {
  rating?: number;
  userRatingCount?: number;
  reviews?: {
    rating?: number;
    publishTime?: string;
    text?: { text?: string };
    originalText?: { text?: string };
    authorAttribution?: { displayName?: string };
  }[];
};

/** Calls Google at most once every 6 hours; on any error it shows nothing rather than failing the page. */
export class HttpPlacesProvider implements PlacesProvider {
  private cached: { at: number; value: GoogleReviews | null } | null = null;

  constructor(
    private readonly opts: { key: string; placeId: string },
    private readonly fetchFn: typeof fetch = fetch,
    private readonly now: () => number = Date.now,
  ) {}

  async reviews(): Promise<GoogleReviews | null> {
    if (this.cached && this.now() - this.cached.at < CACHE_MS) return this.cached.value;
    const value = await this.load();
    this.cached = { at: this.now(), value };
    return value;
  }

  private async load(): Promise<GoogleReviews | null> {
    try {
      const url = `https://places.googleapis.com/v1/places/${encodeURIComponent(this.opts.placeId)}?languageCode=mn`;
      const res = await this.fetchFn(url, {
        headers: { 'X-Goog-Api-Key': this.opts.key, 'X-Goog-FieldMask': 'rating,userRatingCount,reviews' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        console.warn(`[places] Google answered ${res.status}; reviews hidden`);
        return null;
      }
      return toReviews((await res.json()) as PlaceResponse);
    } catch {
      console.warn('[places] Google could not be reached; reviews hidden');
      return null;
    }
  }
}

export function toReviews(body: PlaceResponse): GoogleReviews | null {
  if (typeof body.rating !== 'number') return null;
  return {
    rating: body.rating,
    total: body.userRatingCount ?? 0,
    reviews: (body.reviews ?? []).slice(0, 5).map((r) => ({
      author: r.authorAttribution?.displayName ?? '',
      stars: r.rating ?? 0,
      text: r.text?.text ?? r.originalText?.text ?? '',
      time: r.publishTime ?? '',
    })),
  };
}

/**
 * Real provider when both keys are set. Without them: none in production (the admin switch then
 * shows nothing) and none in development either, so no fake reviews are ever shown on a real site.
 */
export function placesFromEnv(env: NodeJS.ProcessEnv): PlacesProvider | null {
  const key = env.GOOGLE_PLACES_API_KEY?.trim() ?? '';
  const placeId = env.GOOGLE_PLACE_ID?.trim() ?? '';
  return key && placeId ? new HttpPlacesProvider({ key, placeId }) : null;
}
