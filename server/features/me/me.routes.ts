import { getSettings } from '../settings/settings.repository';
import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { logEvent } from '../../lib/log';
import { dateTimeField, idField, nameField, phoneField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentLinkedPatient, requireLinkedPatient, requireSignedIn } from '../auth/auth.middleware';
import { createRequest } from '../appointments/patient-appointments.service';
import * as patientAppointments from '../appointments/patient-appointments.service';
import { modeSchema } from '../files/files.routes';
import * as files from '../files/files.service';
import { listPatientFiles } from '../files/files.repository';
import { redeemLinkCode } from '../patients/link-codes.service';
import { redeemSignInCode } from '../patients/sign-in-codes.service';
import { requestPhoneCode, verifyPhoneCode } from '../patients/phone-sign-in.service';
import { requestLink } from '../patients/patient-links.service';
import * as service from './me.service';

const linkSchema = z.object({ phone: phoneField, fullName: nameField });
const requestSchema = z.object({
  branchId: idField('Салбар'),
  serviceId: idField('Үйлчилгээ'),
  doctorId: idField('Эмч').nullish(),
  startsAt: dateTimeField,
});

/** The patient app. Until reception links the account, no medical, file or payment data. */
export function meRoutes(deps: AppDeps): Router {
  const r = Router();
  const now = () => deps.clock.now();
  const actorOf = (id: string) => ({ kind: 'patient' as const, id });

  r.get(
    '/',
    requireSignedIn,
    handle(async (req, res) => {
      const started = Date.now();
      const me = await service.describeMe(deps.db, req.principal!);
      logEvent('me', 'described', { kind: me.kind, ms: Date.now() - started });
      res.json(me);
    }),
  );

  r.post(
    '/sign-in-code',
    requireSignedIn,
    handle(async (req, res) => {
      const { code } = parseInput(
        z.object({
          code: z
            .string()
            .trim()
            .regex(/^\d{6}$/, { message: 'Код 6 оронтой тоо байна.' }),
        }),
        req.body,
      );
      const account = await redeemSignInCode(deps.db, now(), req.principal!, code);
      res.json({ account: { id: account.id, status: account.status } });
    }),
  );

  // Round 2, change 8: sign in with the registered phone and a one-time SMS code.
  r.post(
    '/phone-code',
    requireSignedIn,
    handle(async (req, res) => {
      const { phone } = parseInput(z.object({ phone: phoneField }), req.body);
      res.json(await requestPhoneCode(deps.db, deps.sms, now(), req.principal!, phone));
    }),
  );

  r.post(
    '/phone-code/verify',
    requireSignedIn,
    handle(async (req, res) => {
      const { phone, code } = parseInput(
        z.object({
          phone: phoneField,
          code: z
            .string()
            .trim()
            .regex(/^\d{6}$/, { message: 'Код 6 оронтой тоо байна.' }),
        }),
        req.body,
      );
      const account = await verifyPhoneCode(deps.db, now(), req.principal!, phone, code);
      res.json({ account: { id: account.id, status: account.status } });
    }),
  );

  r.post(
    '/link-code',
    requireSignedIn,
    handle(async (req, res) => {
      const { code } = parseInput(
        z.object({
          code: z
            .string()
            .trim()
            .regex(/^\d{8}$/, { message: 'Код 8 оронтой тоо байна.' }),
        }),
        req.body,
      );
      const account = await redeemLinkCode(deps.db, now(), req.principal!, code);
      res.json({ account: { id: account.id, status: account.status } });
    }),
  );

  r.post(
    '/patient-link',
    requireSignedIn,
    handle(async (req, res) => {
      const account = await requestLink(deps.db, req.principal!, parseInput(linkSchema, req.body));
      res.status(201).json({ account: { id: account.id, status: account.status, phone: account.phone } });
    }),
  );

  r.get(
    '/appointments',
    requireLinkedPatient,
    handle(async (req, res) => {
      res.json({ appointments: await service.myAppointments(deps.db, currentLinkedPatient(req).patientId, now()) });
    }),
  );

  r.post(
    '/appointments',
    requireLinkedPatient,
    handle(async (req, res) => {
      const me = currentLinkedPatient(req);
      const input = parseInput(requestSchema, req.body);
      const appointment = await deps.db.transaction((tx) =>
        createRequest(tx, now(), actorOf(me.id), me.patientId, 'patient', input),
      );
      res
        .status(201)
        .json({ appointment: { id: appointment.id, status: appointment.status, startsAt: appointment.startsAt } });
    }),
  );

  r.post(
    '/appointments/:id/cancel',
    requireLinkedPatient,
    handle(async (req, res) => {
      const me = currentLinkedPatient(req);
      const { reason } = parseInput(z.object({ reason: z.string().trim().max(500).optional() }), req.body ?? {});
      const a = await patientAppointments.cancelByPatient(
        deps.db,
        now(),
        actorOf(me.id),
        me.patientId,
        paramId(req),
        reason || undefined,
      );
      res.json({ appointment: { id: a.id, status: a.status, lateCancel: a.lateCancel } });
    }),
  );

  r.post(
    '/appointments/:id/move',
    requireLinkedPatient,
    handle(async (req, res) => {
      const me = currentLinkedPatient(req);
      const { startsAt } = parseInput(z.object({ startsAt: dateTimeField }), req.body);
      const a = await patientAppointments.moveByPatient(
        deps.db,
        now(),
        actorOf(me.id),
        me.patientId,
        paramId(req),
        startsAt,
      );
      res.json({ appointment: { id: a.id, status: a.status, startsAt: a.startsAt, moveCount: a.moveCount } });
    }),
  );

  r.get(
    '/invoices',
    requireLinkedPatient,
    handle(async (req, res) => {
      const [invoices, settings] = await Promise.all([
        service.myInvoices(deps.db, currentLinkedPatient(req).patientId, now()),
        getSettings(deps.db),
      ]);
      res.json({ invoices, qpayEnabled: settings.qpayEnabled });
    }),
  );

  r.get(
    '/files',
    requireLinkedPatient,
    handle(async (req, res) => {
      const rows = await listPatientFiles(deps.db, currentLinkedPatient(req).patientId, { sharedOnly: true });
      res.json({ files: rows.map(files.toFileDto) });
    }),
  );

  r.get(
    '/files/:id/link',
    requireLinkedPatient,
    handle(async (req, res) => {
      const mode = parseInput(modeSchema, req.query.mode ?? 'view');
      res.json(await files.linkForPatient(deps.db, deps.storage, currentLinkedPatient(req), paramId(req), mode));
    }),
  );
  return r;
}
