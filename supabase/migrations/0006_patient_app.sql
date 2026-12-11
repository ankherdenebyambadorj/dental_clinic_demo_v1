-- Patient app (/app): the patient's own reminder switch.
-- When it is off, reception does not get a reminder call for this patient.

alter table public.patient_accounts
  add column if not exists reminders_enabled boolean not null default true;
