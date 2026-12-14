import { and, eq, isNull } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { patients, pushSubscriptions } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { notFound } from '../../lib/errors';
import { handle, paramId } from '../../lib/http';
import { parseInput } from '../../lib/validate';
import { currentLinkedPatient, currentStaff, requireLinkedPatient, requireStaff } from '../auth/auth.middleware';
import { getSettings } from '../settings/settings.repository';
import { runReminders, smsSummary } from './notify.service';

const smsSchema = z.object({ enabled: z.boolean({ message: 'SMS авах эсэхээ сонгоно уу.' }) });
const monthSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Сараа ОООО-СС хэлбэрээр сонгоно уу.' }),
});
const key = (label: string) =>
  z
    .string({ message: `${label} алга. Мэдэгдлийг дахин асаана уу.` })
    .regex(/^[A-Za-z0-9_-]{8,200}$/, { message: `${label} буруу байна. Мэдэгдлийг дахин асаана уу.` });
const subscriptionSchema = z.object({
  endpoint: z
    .string({ message: 'Мэдэгдлийн хаяг алга.' })
    .max(1000)
    .regex(/^https:\/\/\S+$/, { message: 'Мэдэгдлийн хаяг https://-ээр эхэлнэ.' }),
  keys: z.object({ p256dh: key('Түлхүүр'), auth: key('Нууц') }),
});
const endpointSchema = subscriptionSchema.pick({ endpoint: true });

/** Step 3C: SMS reminders (opt-out, monthly cost) and web push for /app. */
export function notifyRoutes(deps: AppDeps): Router {
  const r = Router();
  const now = () => deps.clock.now();

  // Staff
  r.post(
    '/admin/reminders/run',
    requireStaff('settings.manage'),
    handle(async (_req, res) => {
      res.json(await runReminders(deps.db, deps, now()));
    }),
  );
  r.get(
    '/sms-log/summary',
    requireStaff('reports.view'),
    handle(async (req, res) => {
      const { month } = parseInput(monthSchema, req.query);
      res.json(await smsSummary(deps.db, month));
    }),
  );
  r.patch(
    '/patients/:id/sms',
    requireStaff('patients.manage'),
    handle(async (req, res) => {
      const { enabled } = parseInput(smsSchema, req.body);
      const id = paramId(req);
      const row = await deps.db.transaction(async (tx) => {
        const [p] = await tx.update(patients).set({ smsOptOut: !enabled }).where(eq(patients.id, id)).returning();
        if (!p) throw notFound('Өвчтөн олдсонгүй.');
        await writeAudit(tx, { kind: 'staff', id: currentStaff(req).id }, 'patient.sms_set', 'patient', id, {
          enabled,
        });
        return p;
      });
      res.json({ enabled: !row.smsOptOut });
    }),
  );

  // Patient app
  r.get(
    '/me/sms',
    requireLinkedPatient,
    handle(async (req, res) => {
      const [p] = await deps.db
        .select({ optOut: patients.smsOptOut })
        .from(patients)
        .where(eq(patients.id, currentLinkedPatient(req).patientId));
      const s = await getSettings(deps.db);
      res.json({ enabled: !p?.optOut, available: s.smsEnabled });
    }),
  );
  r.patch(
    '/me/sms',
    requireLinkedPatient,
    handle(async (req, res) => {
      const { enabled } = parseInput(smsSchema, req.body);
      const me = currentLinkedPatient(req);
      await deps.db.transaction(async (tx) => {
        await tx.update(patients).set({ smsOptOut: !enabled }).where(eq(patients.id, me.patientId));
        await writeAudit(tx, { kind: 'patient', id: me.id }, 'patient.sms_set', 'patient', me.patientId, { enabled });
      });
      res.json({ enabled });
    }),
  );
  r.get(
    '/me/push-config',
    requireLinkedPatient,
    handle(async (_req, res) => {
      const s = await getSettings(deps.db);
      const on = s.pushEnabled && !!deps.push;
      res.json({ enabled: on, publicKey: on ? deps.push!.publicKey : null });
    }),
  );
  r.post(
    '/me/push-subscriptions',
    requireLinkedPatient,
    handle(async (req, res) => {
      const input = parseInput(subscriptionSchema, req.body);
      const me = currentLinkedPatient(req);
      // A browser has one endpoint; signing in as someone else on it moves it to them.
      await deps.db
        .insert(pushSubscriptions)
        .values({ patientAccountId: me.id, endpoint: input.endpoint, ...input.keys, createdAt: now() })
        .onConflictDoUpdate({
          target: pushSubscriptions.endpoint,
          set: { patientAccountId: me.id, ...input.keys, createdAt: now(), revokedAt: null },
        });
      res.status(201).json({ ok: true });
    }),
  );
  r.post(
    '/me/push-subscriptions/remove',
    requireLinkedPatient,
    handle(async (req, res) => {
      const { endpoint } = parseInput(endpointSchema, req.body);
      await deps.db
        .update(pushSubscriptions)
        .set({ revokedAt: now() })
        .where(
          and(
            eq(pushSubscriptions.endpoint, endpoint),
            eq(pushSubscriptions.patientAccountId, currentLinkedPatient(req).id),
            isNull(pushSubscriptions.revokedAt),
          ),
        );
      res.json({ ok: true });
    }),
  );
  return r;
}
