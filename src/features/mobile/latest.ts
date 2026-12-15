/** Outcome of a call: only the most recent call's result may be applied to the screen. */
export type Latest<T> = { latest: true; value: T } | { latest: false; value?: T };

/**
 * Wraps async loads so an older load that finishes after a newer one cannot overwrite it.
 * Errors of superseded calls are dropped; errors of the latest call are thrown.
 */
export function latestOnly<T>() {
  let seq = 0;
  return async (fn: () => Promise<T>): Promise<Latest<T>> => {
    const mine = ++seq;
    try {
      const value = await fn();
      return mine === seq ? { latest: true, value } : { latest: false, value };
    } catch (err) {
      if (mine !== seq) return { latest: false };
      throw err;
    }
  };
}
