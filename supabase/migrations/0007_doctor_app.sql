-- Doctor app (Prompt 6): advice for the patient, kept apart from the internal note.
-- Safe to paste into the Supabase SQL editor after 0001-0006.

alter table public.visits
  -- Shown to the patient in the patient app. The internal note never is.
  add column if not exists patient_advice text not null default ''
    check (length(patient_advice) <= 10000);
