import type { SessionRevoker } from './auth/sessions';
import type { PlacesProvider } from './integrations/places';
import express, { type Express } from 'express';
import type { AuthVerifier } from './auth/verifier';
import type { Db } from './db/client';
import { appointmentRoutes } from './features/appointments/appointments.routes';
import { auditRoutes } from './features/audit/audit.routes';
import { authenticate } from './features/auth/auth.middleware';
import { publicRoutes } from './features/booking/public.routes';
import type { BookingLimits } from './features/booking/rate-limit';
import { bundleRoutes } from './features/catalog/bundles.routes';
import { catalogRoutes } from './features/catalog/catalog.routes';
import { createClinicInfo } from './features/clinic/clinic.service';
import { transferRoutes } from './features/transfers/transfers.routes';
import { doctorAppRoutes } from './features/doctor-app/doctor-app.routes';
import { clinicAdminRoutes } from './features/clinic-admin/clinic-admin.routes';
import { locationRoutes } from './features/locations/locations.routes';
import { fileRoutes } from './features/files/files.routes';
import { holidayRoutes } from './features/holidays/holidays.routes';
import { meRoutes } from './features/me/me.routes';
import { patientLinkRoutes } from './features/patients/patient-links.routes';
import { patientAppRoutes } from './features/patient-app/patient-app.routes';
import { patientRoutes } from './features/patients/patients.routes';
import { paymentRoutes } from './features/payments/payments.routes';
import { profileRoutes } from './features/profile/profile.routes';
import { pwaRoutes } from './features/pwa/pwa.routes';
import { reminderRoutes } from './features/reminders/reminders.routes';
import { reportRoutes } from './features/reports/reports.routes';
import { siteRoutes } from './features/site/site.routes';
import { clockRoutes } from './features/team-desk/clock.routes';
import { teamDeskRoutes } from './features/team-desk/team-desk.routes';
import { notificationRoutes } from './features/notifications/notifications.routes';
import { moneyOpsRoutes } from './features/money-ops/money-ops.routes';
import { settingsRoutes } from './features/settings/settings.routes';
import { teamRoutes } from './features/team/team.routes';
import { treatmentRoutes } from './features/treatment/treatment.routes';
import { visitRoutes } from './features/visits/visits.routes';
import { errorHandler, notFound, responseDeadline } from './lib/errors';
import { requestLog } from './lib/log';
import type { Clock } from './lib/time';
import type { FileStorage } from './storage/storage';
import type { QpayGateway } from './integrations/qpay';
import type { SmsGateway } from './integrations/sms';
import type { PushGateway } from './integrations/webpush';
import { notifyRoutes } from './features/notify/notify.routes';
import { clinicalRoutes } from './features/clinical/clinical.routes';
import { familyRoutes } from './features/family/family.routes';
import { seoRoutes, websiteRoutes } from './features/website/website.routes';
import { LiveHub } from './features/live/live.hub';
import { liveRoutes, publishWrites } from './features/live/live.routes';

/** What the browser needs to start Google sign-in. Only the publishable key is exposed. */
export type PublicAuthConfig = { mode: 'supabase'; supabaseUrl: string; publishableKey: string } | { mode: 'dev' };

export interface AppDeps {
  db: Db;
  verifier: AuthVerifier;
  storage: FileStorage;
  /** Ends a staff member's auth sessions when they are deactivated. */
  sessions: SessionRevoker;
  clock: Clock;
  adminEmail: string | null;
  publicAuth: PublicAuthConfig;
  bookingLimits: BookingLimits;
  /** QPay: the fake in development and tests; null in production without QPAY_* keys. */
  qpay?: QpayGateway | null;
  /** SMS reminders: the fake in development and tests; null in production without SMS_* keys. */
  sms?: SmsGateway | null;
  /** Web push: the fake in development and tests; null in production without VAPID_* keys. */
  push?: PushGateway | null;
  /** Google reviews on the website (Places API); null when the keys are missing. */
  places?: PlacesProvider | null;
  /** How long to wait for Supabase Auth before answering 503. Default 10 s. */
  authTimeoutMs?: number;
  /** Database limit for the sign-in lookups and first-admin claim. Default 8 s. */
  authDbTimeoutMs?: number;
  /** Any API request without an answer after this gets 503 JSON. Default 30 s. */
  responseDeadlineMs?: number;
  /** Tells open staff screens what changed (server-sent events). One per process by default. */
  live?: LiveHub;
}

/** The API. Static files for the web app are added by server/index.ts. */
export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const api = express.Router();
  api.use(express.json({ limit: '100kb' }));
  api.use(requestLog);
  api.use(responseDeadline(deps.responseDeadlineMs ?? 30_000));
  const live = deps.live ?? new LiveHub();
  api.use(
    authenticate({
      db: deps.db,
      verifier: deps.verifier,
      adminEmail: deps.adminEmail,
      authTimeoutMs: deps.authTimeoutMs,
      authDbTimeoutMs: deps.authDbTimeoutMs,
      // A first sign-in that turns an invite into a staff row happens on a GET: announce it here.
      onStaffClaimed: () => live.publish('team'),
    }),
  );

  api.use(publishWrites(live));
  api.use(liveRoutes(live));

  const clinic = createClinicInfo(deps.db, deps.storage, deps.clock);
  // Before /me: the patient's QPay routes live under /me as well.
  api.use(moneyOpsRoutes(deps));
  api.use(notifyRoutes(deps));
  api.use(clinicalRoutes(deps));
  api.use(familyRoutes(deps));
  api.use(websiteRoutes(deps));
  api.use('/public', publicRoutes(deps, clinic));
  api.use('/me', patientAppRoutes(deps));
  api.use('/me', meRoutes(deps));
  api.use(appointmentRoutes(deps));
  api.use(reminderRoutes(deps));
  api.use(visitRoutes(deps));
  api.use(patientRoutes(deps));
  api.use(patientLinkRoutes(deps));
  api.use(bundleRoutes(deps));
  api.use(paymentRoutes(deps));
  api.use(fileRoutes(deps));
  api.use(catalogRoutes(deps));
  api.use(teamRoutes(deps));
  api.use(settingsRoutes(deps, () => clinic.invalidate()));
  api.use(clinicAdminRoutes(deps, () => clinic.invalidate()));
  api.use(locationRoutes(deps, () => clinic.invalidate()));
  api.use(auditRoutes(deps));
  api.use(holidayRoutes(deps));
  api.use(reportRoutes(deps));
  api.use(treatmentRoutes(deps));
  api.use(profileRoutes(deps));
  api.use(doctorAppRoutes(deps));
  api.use(transferRoutes(deps));
  api.use(siteRoutes(deps));
  api.use(teamDeskRoutes(deps));
  api.use(notificationRoutes(deps));
  api.use(clockRoutes(deps));
  api.use((_req, _res, next) => next(notFound('Ийм хаяг алга. Хуудсаа шинэчилнэ үү.')));

  // Installable apps (/app and /doctor): manifest, icons and service worker.
  app.use(pwaRoutes(deps, clinic));
  app.use(seoRoutes(deps));
  app.use('/api', api);
  app.use('/api', errorHandler);
  return app;
}
