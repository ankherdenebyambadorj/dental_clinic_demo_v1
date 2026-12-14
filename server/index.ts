import path from 'node:path';
import express from 'express';
import { createApp, type PublicAuthConfig } from './app';
import { DevAuthVerifier, SupabaseAuthVerifier } from './auth/verifier';
import { ConfigError, loadConfig } from './config';
import { createDb, createPool } from './db/client';
import { DEFAULT_BOOKING_LIMITS } from './features/booking/rate-limit';
import { installProcessGuards } from './lib/process-guards';
import { isPagePath } from './lib/spa';
import { systemClock } from './lib/time';
import { FakeSessionRevoker, SupabaseSessionRevoker } from './auth/sessions';
import { FakeFileStorage, SupabaseFileStorage } from './storage/storage';
import { qpayFromEnv } from './integrations/qpay';
import { smsFromEnv } from './integrations/sms';
import { readFileSync } from 'node:fs';
import { placesFromEnv } from './integrations/places';
import { injectMeta, pageMeta } from './features/website/seo';
import { pushFromEnv } from './integrations/webpush';
import { startReminders } from './features/notify/scheduler';
import { startMonthlyReports } from './features/money-ops/scheduler';

/** Development only: serves the in-memory files so logos, photos and previews show. */
function serveFakeStorage(storage: FakeFileStorage): express.RequestHandler {
  return (req, res) => {
    const object = storage.objects.get(decodeURIComponent(req.path.slice(1)));
    if (!object) return void res.status(404).json({ code: 'not_found', message: 'Файл олдсонгүй.' });
    res.type(object.contentType).send(Buffer.from(object.data));
  };
}

async function main(): Promise<void> {
  installProcessGuards();
  const config = loadConfig(process.env);
  const db = createDb(createPool(config.databaseUrl));

  const supabase = config.supabase;
  const publicAuth: PublicAuthConfig = supabase
    ? { mode: 'supabase', supabaseUrl: supabase.url, publishableKey: supabase.publishableKey }
    : { mode: 'dev' };

  // Without Supabase secrets (development only) a fake sign-in and in-memory storage are used.
  const storage = supabase ? new SupabaseFileStorage(supabase) : new FakeFileStorage();
  const sms = smsFromEnv(process.env, config.production);
  const push = pushFromEnv(process.env, config.production);
  const app = createApp({
    db,
    verifier: supabase ? new SupabaseAuthVerifier(supabase) : new DevAuthVerifier(),
    storage,
    sessions: supabase ? new SupabaseSessionRevoker(supabase) : new FakeSessionRevoker(),
    clock: systemClock,
    adminEmail: config.adminEmail,
    publicAuth,
    bookingLimits: DEFAULT_BOOKING_LIMITS,
    qpay: qpayFromEnv(process.env, config.production),
    sms,
    push,
    places: placesFromEnv(process.env),
  });
  startMonthlyReports(db, systemClock);
  startReminders(db, { sms, push }, systemClock);

  if (storage instanceof FakeFileStorage) app.use('/fake-storage', serveFakeStorage(storage));

  if (config.production) {
    const clientDir = path.resolve(import.meta.dirname, '../client');
    app.use(express.static(clientDir, { index: false, maxAge: '1h' }));
    // Single-page app: the website pages, /book, /app, /doctor and /staff all load index.html.
    // no-cache: after a deploy every page (/ is now the website) loads the new build at once.
    const indexHtml = readFileSync(path.join(clientDir, 'index.html'), 'utf8');
    app.get(/^(?!\/api\/).*/, (req, res, next) => {
      if (!isPagePath(req.path)) return void res.status(404).json({ code: 'not_found', message: 'Файл олдсонгүй.' });
      // Each page gets its own title and description (a blog article its own), on the clinic's domain.
      const url = `${req.protocol}://${req.get('host') ?? 'localhost'}${req.path}`;
      // The tags are an extra: if the database cannot answer, the page still opens without them.
      pageMeta(db, req.path)
        .then((meta) => injectMeta(indexHtml, meta, url))
        .catch((err: unknown) => {
          console.error('[seo] page meta failed', err instanceof Error ? err.name : 'unknown');
          return indexHtml;
        })
        .then((html) => res.set('Cache-Control', 'no-cache').type('html').send(html), next);
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }

  app.listen(config.port, () => console.log(`[server] listening on port ${config.port}`));
}

main().catch((err: unknown) => {
  if (err instanceof ConfigError) {
    console.error(`[config] ${err.message}`);
  } else {
    console.error('[server] failed to start', err instanceof Error ? err.name : 'unknown');
  }
  process.exit(1);
});
