import { describe, expect, it } from 'vitest';
import { ApiError } from '../../lib/api';
import type { TeamClient } from './client';
import { clockOutBeforeSignOut, takeAutoClockIn, type FlagStore } from './clockSession';
import { GEO_MESSAGES, type GeoSource } from './geo';

const memory = (): FlagStore => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};
const at: GeoSource = {
  getCurrentPosition: (ok) => ok({ coords: { latitude: 47.9, longitude: 106.9, accuracy: 20 } }),
};
const denied: GeoSource = { getCurrentPosition: (_ok, fail) => fail?.({ code: 1 }) };

function fakeClient(open: boolean, outError?: ApiError) {
  const posts: { path: string; body: unknown }[] = [];
  const client: TeamClient = {
    get: <T>() => Promise.resolve({ open: open ? { clockIn: '2026-12-14T01:00:00Z' } : null } as T),
    post: <T>(path: string, body: unknown) => {
      posts.push({ path, body });
      return outError ? Promise.reject(outError) : Promise.resolve({} as T);
    },
  };
  return { client, posts };
}

describe('Нэвтэрсний дараах автомат ирц', () => {
  it('нэвтэрсний дараа нэг л удаа оролдоно; гарахад дахин боломжтой болно', async () => {
    const store = memory();
    expect(takeAutoClockIn(store)).toBe(true);
    expect(takeAutoClockIn(store)).toBe(false);
    await clockOutBeforeSignOut(fakeClient(false).client, at, store);
    expect(takeAutoClockIn(store)).toBe(true);
  });
});

describe('Гарахдаа явсан цаг', () => {
  it('нээлттэй ээлжийг байршилтайгаар хаана; нээлттэй ээлжгүй бол юу ч илгээхгүй', async () => {
    const open = fakeClient(true);
    expect(await clockOutBeforeSignOut(open.client, at, memory())).toBeNull();
    expect(open.posts).toEqual([{ path: '/clock/out', body: { latitude: 47.9, longitude: 106.9, accuracy: 20 } }]);
    const closed = fakeClient(false);
    expect(await clockOutBeforeSignOut(closed.client, denied, memory())).toBeNull();
    expect(closed.posts).toEqual([]);
  });

  it('байршил зөвшөөрөөгүй эсвэл эмнэлгээс гадна бол шалтгааныг буцаана', async () => {
    expect(await clockOutBeforeSignOut(fakeClient(true).client, denied, memory())).toBe(GEO_MESSAGES.denied);
    const outside = new ApiError(403, 'outside_clinic', 'Та эмнэлэг дээр байхгүй');
    expect(await clockOutBeforeSignOut(fakeClient(true, outside).client, at, memory())).toBe('Та эмнэлэг дээр байхгүй');
  });
});
