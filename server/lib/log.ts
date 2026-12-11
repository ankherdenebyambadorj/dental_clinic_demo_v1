import type { RequestHandler } from 'express';

type Detail = string | number | boolean | null;

/**
 * One structured log line. Callers pass ids, codes and timings only:
 * never tokens, emails, names, phones or medical data.
 */
export function logEvent(area: string, event: string, details: Record<string, Detail> = {}): void {
  if (process.env.VITEST && !process.env.LOG_IN_TESTS) return;
  const parts = Object.entries(details).map(([k, v]) => `${k}=${String(v)}`);
  console.log(`[${area}] ${event}${parts.length ? ` ${parts.join(' ')}` : ''}`);
}

/** Path without query string or ids, so logs never carry search text or record ids. */
export function safePath(originalUrl: string): string {
  const path = originalUrl.split('?')[0];
  return path.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id');
}

/** Logs every API request when it finishes, or when the client goes away before an answer. */
export const requestLog: RequestHandler = (req, res, next) => {
  const started = Date.now();
  let done = false;
  const finish = (outcome: 'done' | 'aborted') => {
    if (done) return;
    done = true;
    logEvent('req', outcome, {
      method: req.method,
      path: safePath(req.originalUrl),
      status: outcome === 'done' ? res.statusCode : null,
      auth: Boolean(req.get('authorization')),
      ms: Date.now() - started,
    });
  };
  res.on('finish', () => finish('done'));
  res.on('close', () => finish(res.writableFinished ? 'done' : 'aborted'));
  next();
};
