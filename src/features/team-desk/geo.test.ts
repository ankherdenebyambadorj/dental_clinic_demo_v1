import { describe, expect, it } from 'vitest';
import { GEO_MESSAGES, readFix, type GeoSource } from './geo';

const answering = (result: { coords?: { latitude: number; longitude: number; accuracy: number }; code?: number }) =>
  ({
    getCurrentPosition: (ok, fail) =>
      result.coords ? ok({ coords: result.coords }) : fail?.({ code: result.code ?? 2 }),
  }) satisfies GeoSource;

describe('Хөтчийн байршил', () => {
  it('байршлыг өргөрөг, уртраг, нарийвчлалаар буцаана', async () => {
    const fix = await readFix(answering({ coords: { latitude: 47.9, longitude: 106.9, accuracy: 30 } }));
    expect(fix).toEqual({ latitude: 47.9, longitude: 106.9, accuracy: 30 });
  });

  it('зөвшөөрөл өгөөгүй, тодорхойлж чадаагүй, хугацаа дууссан, хөтөч дэмжихгүй үед ойлгомжтой мессеж', async () => {
    await expect(readFix(answering({ code: 1 }))).rejects.toThrow(GEO_MESSAGES.denied);
    await expect(readFix(answering({ code: 2 }))).rejects.toThrow(GEO_MESSAGES.unavailable);
    await expect(readFix(answering({ code: 3 }))).rejects.toThrow(GEO_MESSAGES.timeout);
    await expect(readFix(undefined)).rejects.toThrow(GEO_MESSAGES.unsupported);
    expect(GEO_MESSAGES.denied).toMatch(/зөвшөөр/);
  });
});
