-- Round 2, change 8: patients sign in with the phone number reception registered and a
-- one-time SMS code. The code is a row in patient_link_codes (kind 'sms', made by no staff
-- member), and the SMS is logged in sms_log so its cost shows with the reminders.

alter table public.patient_link_codes alter column created_by drop not null;
alter table public.patient_link_codes drop constraint if exists patient_link_codes_kind_check;
alter table public.patient_link_codes add constraint patient_link_codes_kind_check
  check (kind in ('link', 'sign_in', 'sms'));
alter table public.patient_link_codes drop constraint if exists patient_link_codes_staff_made;
alter table public.patient_link_codes add constraint patient_link_codes_staff_made
  check (kind = 'sms' or created_by is not null);

alter table public.sms_log alter column appointment_id drop not null;
alter table public.sms_log drop constraint if exists sms_log_kind_check;
alter table public.sms_log add constraint sms_log_kind_check
  check (kind in ('reminder_1d', 'sign_in_code'));
alter table public.sms_log drop constraint if exists sms_log_reminder_has_appointment;
alter table public.sms_log add constraint sms_log_reminder_has_appointment
  check (kind <> 'reminder_1d' or appointment_id is not null);
