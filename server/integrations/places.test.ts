import { describe, expect, it, vi } from 'vitest';
import { HttpPlacesProvider, placesFromEnv, toReviews } from './places';

describe('Google Places адаптер', () => {
  it('Google-ийн хариуг сэтгэгдэл болгож, 6 цаг хадгална', async () => {
    const body = {
      rating: 4.7,
      userRatingCount: 88,
      reviews: [
        {
          rating: 5,
          publishTime: '2026-11-01T00:00:00Z',
          text: { text: 'Сайн' },
          authorAttribution: { displayName: 'А' },
        },
      ],
    };
    const fetchFn = vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
    let now = 0;
    const p = new HttpPlacesProvider({ key: 'k', placeId: 'place' }, fetchFn, () => now);
    expect(await p.reviews()).toEqual({
      rating: 4.7,
      total: 88,
      reviews: [{ author: 'А', stars: 5, text: 'Сайн', time: '2026-11-01T00:00:00Z' }],
    });
    now = 60 * 60 * 1000;
    await p.reviews();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>)['X-Goog-Api-Key']).toBe('k');
  });

  it('алдаа, үнэлгээгүй хариунд юу ч харуулахгүй; түлхүүргүй бол адаптер үүсэхгүй', async () => {
    const failing = new HttpPlacesProvider(
      { key: 'k', placeId: 'p' },
      vi.fn(async () => new Response('', { status: 403 })),
    );
    expect(await failing.reviews()).toBeNull();
    expect(toReviews({})).toBeNull();
    expect(placesFromEnv({})).toBeNull();
    expect(placesFromEnv({ GOOGLE_PLACES_API_KEY: 'k', GOOGLE_PLACE_ID: 'p' })).toBeInstanceOf(HttpPlacesProvider);
  });
});
