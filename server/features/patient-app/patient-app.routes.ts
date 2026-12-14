import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { writeAudit } from '../../lib/audit';
import { handle } from '../../lib/http';
import { dateField, idField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentLinkedPatient, requireLinkedPatient } from '../auth/auth.middleware';
import { DEFAULT_CLINIC_NAME } from '../clinic/clinic.service';
import { myInvoices } from '../me/me.service';
import { findPatient } from '../patients/patients.repository';
import { getSettingsAt, ruleNotice } from '../settings/rule-changes.service';
import { getSettings } from '../settings/settings.repository';
import { howToPayTexts, ruleTexts } from './appointment-actions';
import { freeTimes, nearestFreeTime } from './availability.service';
import { exportPatientZip } from './export.service';
import { setReminders } from './preferences.repository';
import { letterData, renderReferenceLetterPdf } from './reference-letter';
import { renderTreatmentSummaryPdf } from './summary-pdf';
import { myTreatment } from './treatment.service';

const timesSchema = z.union([
  z.object({ date: dateField, appointmentId: idField('Цаг захиалга') }).strict(),
  z
    .object({
      date: dateField,
      branchId: idField('Салбар'),
      serviceId: idField('Үйлчилгээ'),
      doctorId: idField('Эмч').optional(),
    })
    .strict(),
]);
const letterSchema = z.object({
  visitId: idField('Үзлэг'),
  purpose: z.enum(['insurance', 'employer'], { message: 'Зорилгоо сонгоно уу: даатгал эсвэл ажил олгогч.' }),
});
const preferencesSchema = z.object({ remindersEnabled: z.boolean({ message: 'Сануулгыг асаах эсвэл унтраана уу.' }) });

/**
 * More of the patient app API, mounted at /api/me before the core /me routes.
 * Every route reads the patient id from the signed-in account, never from the request.
 */
export function patientAppRoutes(deps: AppDeps): Router {
  const r = Router();
  const now = () => deps.clock.now();

  // Patient data must not stay in any browser or proxy cache (offline copies are the app's own choice).
  r.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  r.get(
    '/rules',
    requireLinkedPatient,
    handle(async (_req, res) => {
      const s = await getSettingsAt(deps.db, now());
      const notice = await ruleNotice(deps.db, now());
      res.json({
        freeHours: s.freeHours,
        lockHours: s.lockHours,
        maxMoves: s.maxMoves,
        texts: ruleTexts(s),
        howToPay: howToPayTexts(s.qpayEnabled),
        // A new rule set that starts soon or started recently: the app shows it as a notice.
        notice: notice && { ...notice, texts: ruleTexts(notice.rules) },
      });
    }),
  );

  r.get(
    '/preferences',
    requireLinkedPatient,
    handle(async (req, res) => {
      res.json({ remindersEnabled: currentLinkedPatient(req).remindersEnabled });
    }),
  );

  r.patch(
    '/preferences',
    requireLinkedPatient,
    handle(async (req, res) => {
      const me = currentLinkedPatient(req);
      const { remindersEnabled } = parseInput(preferencesSchema, req.body);
      const row = await deps.db.transaction(async (tx) => {
        const saved = await setReminders(tx, me.id, remindersEnabled);
        await writeAudit(tx, { kind: 'patient', id: me.id }, 'patient.preferences', 'patient_account', me.id, {
          remindersEnabled,
        });
        return saved;
      });
      res.json(row);
    }),
  );

  r.get(
    '/treatment',
    requireLinkedPatient,
    handle(async (req, res) => {
      res.json(await myTreatment(deps.db, currentLinkedPatient(req).patientId));
    }),
  );

  r.get(
    '/available-times',
    requireLinkedPatient,
    handle(async (req, res) => {
      const query = parseInput(timesSchema, req.query);
      res.json({ times: await freeTimes(deps.db, now(), currentLinkedPatient(req).patientId, query) });
    }),
  );

  r.get(
    '/nearest-time',
    requireLinkedPatient,
    handle(async (req, res) => {
      const { appointmentId } = parseInput(z.object({ appointmentId: idField('Цаг захиалга') }), req.query);
      res.json({ slot: await nearestFreeTime(deps.db, now(), currentLinkedPatient(req).patientId, appointmentId) });
    }),
  );

  r.get(
    '/reference-letter.pdf',
    requireLinkedPatient,
    handle(async (req, res) => {
      const me = currentLinkedPatient(req);
      const { visitId, purpose } = parseInput(letterSchema, req.query);
      const [settings, data] = await Promise.all([getSettings(deps.db), letterData(deps.db, me.patientId, visitId)]);
      const pdf = await renderReferenceLetterPdf({
        clinic: {
          name: settings.clinicName.trim() || DEFAULT_CLINIC_NAME,
          address: settings.clinicAddress,
          phone: settings.clinicPhone,
        },
        purpose,
        generatedAt: now(),
        data,
      });
      await writeAudit(deps.db, { kind: 'patient', id: me.id }, 'patient.reference_letter', 'patient', me.patientId, {
        visitId,
        purpose,
      });
      res.set('Content-Type', 'application/pdf');
      res.set('Content-Disposition', 'attachment; filename="reference-letter.pdf"');
      res.send(pdf);
    }),
  );

  r.get(
    '/treatment-summary.pdf',
    requireLinkedPatient,
    handle(async (req, res) => {
      const me = currentLinkedPatient(req);
      const [settings, patient, treatment, invoices] = await Promise.all([
        getSettings(deps.db),
        findPatient(deps.db, me.patientId),
        myTreatment(deps.db, me.patientId),
        myInvoices(deps.db, me.patientId, now()),
      ]);
      const pdf = await renderTreatmentSummaryPdf({
        clinicName: settings.clinicName.trim() || DEFAULT_CLINIC_NAME,
        patientName: patient?.fullName ?? '',
        generatedAt: now(),
        treatment,
        balance: invoices.reduce((sum, i) => sum + Math.max(i.balance, 0), 0),
      });
      await writeAudit(deps.db, { kind: 'patient', id: me.id }, 'patient.summary_pdf', 'patient', me.patientId);
      res.set('Content-Type', 'application/pdf');
      res.set('Content-Disposition', 'attachment; filename="treatment-summary.pdf"');
      res.send(pdf);
    }),
  );

  r.get(
    '/export.zip',
    requireLinkedPatient,
    handle(async (req, res) => {
      const zip = await exportPatientZip(deps.db, deps.storage, currentLinkedPatient(req), now());
      res.set('Content-Type', 'application/zip');
      res.set('Content-Disposition', 'attachment; filename="my-data.zip"');
      res.send(Buffer.from(zip));
    }),
  );
  return r;
}
