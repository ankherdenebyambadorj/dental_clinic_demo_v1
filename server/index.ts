import path from 'node:path';
import express from 'express';
import { createApp, type PublicAuthConfig } from './app';
import { DevAuthVerifier, SupabaseAuthVerifier } from './auth/verifier';
import { ConfigError, loadConfig } from './config';
import { createDb, createPool } from './db/client';
import { DEFAULT_BOOKING_LIMITS } from './features/booking/rate-limit';
import { systemClock } from './lib/time';
import { FakeFileStorage, SupabaseFileStorage } from './storage/storage';

/** A stray rejection or exception is logged (name and code only) instead of stopping the server. */
function installProcessGuards(): void {
  const describe = (err: unknown) =>
    err instanceof Error ? `${err.name} ${String((err as { code?: unknown }).code ?? '')}`.trim() : 'unknown';
  process.on('unhandledRejection', (err) => console.error('[process] unhandled rejection', describe(err)));
  process.on('uncaughtException', (err) => console.error('[process] uncaught exception', describe(err)));
}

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
  const app = createApp({
    db,
    verifier: supabase ? new SupabaseAuthVerifier(supabase) : new DevAuthVerifier(),
    storage,
    clock: systemClock,
    adminEmail: config.adminEmail,
    publicAuth,
    bookingLimits: DEFAULT_BOOKING_LIMITS,
  });

  if (storage instanceof FakeFileStorage) app.use('/fake-storage', serveFakeStorage(storage));

  if (config.production) {
    const clientDir = path.resolve(import.meta.dirname, '../client');
    app.use(express.static(clientDir, { index: false, maxAge: '1h' }));
    // Single-page app: /, /book, /app, /doctor all load index.html.
    app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(clientDir, 'index.html')));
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
