import { describe, expect, it } from 'vitest';
import { latestOnly } from './latest';

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe('latestOnly', () => {
  it('хуучин хүсэлтийн хариу сүүлд ирсэн ч шинэ хариуг дарахгүй', async () => {
    const run = latestOnly<number>();
    const old = deferred<number>();
    const fresh = deferred<number>();
    const first = run(() => old.promise);
    const second = run(() => fresh.promise);
    fresh.resolve(0);
    old.resolve(80000);
    expect(await second).toEqual({ latest: true, value: 0 });
    expect(await first).toEqual({ latest: false, value: 80000 });
  });

  it('ганц хүсэлтийн хариуг хэрэглэнэ', async () => {
    const run = latestOnly<string>();
    expect(await run(async () => 'ok')).toEqual({ latest: true, value: 'ok' });
  });

  it('хуучин хүсэлтийн алдааг шинэ хүсэлт явж байхад үл тооно', async () => {
    const run = latestOnly<number>();
    const old = deferred<number>();
    const first = run(() => old.promise.then(() => Promise.reject(new Error('сүлжээ'))));
    const second = run(async () => 1);
    old.resolve(0);
    await expect(first).resolves.toEqual({ latest: false });
    await expect(second).resolves.toEqual({ latest: true, value: 1 });
  });
});
