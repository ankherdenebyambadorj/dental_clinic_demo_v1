import { Router, type RequestHandler } from 'express';
import { requireStaff } from '../auth/auth.middleware';
import { areaOf, type LiveHub } from './live.hub';

const WRITE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/** Comments that keep proxies from closing a quiet stream. */
const HEARTBEAT_MS = 25_000;
/** The stream ends after this; the browser opens a new one, so access is checked again. */
const MAX_STREAM_MS = 10 * 60_000;

/** After a change answered 2xx, the hub announces the changed area. Reads never publish. */
export function publishWrites(hub: LiveHub): RequestHandler {
  return (req, res, next) => {
    if (WRITE.has(req.method)) {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) hub.publish(areaOf(req.originalUrl));
      });
    }
    next();
  };
}

/** GET /api/live: server-sent events for signed-in, active staff (admin, reception, doctor). */
export function liveRoutes(hub: LiveHub, opts: { heartbeatMs?: number; maxMs?: number } = {}): Router {
  const router = Router();
  router.get('/live', requireStaff(), (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      // Nginx-style proxies: pass events through at once.
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n: ready\n\n');
    const stop = hub.subscribe((event) => res.write(`event: change\ndata: ${JSON.stringify(event)}\n\n`));
    const beat = setInterval(() => res.write(': ping\n\n'), opts.heartbeatMs ?? HEARTBEAT_MS);
    const end = setTimeout(() => res.end(), opts.maxMs ?? MAX_STREAM_MS);
    req.on('close', () => {
      stop();
      clearInterval(beat);
      clearTimeout(end);
    });
  });
  return router;
}
