-- Step 2D.1 (option A): a patient without a Google account signs in with a 6-digit code
-- from reception (Supabase anonymous sign-in). Off by default; Google + 8-digit code stays.

alter table public.settings add column if not exists code_sign_in_enabled boolean not null default false;

-- 'link': 8 digits for a Google account (30 minutes). 'sign_in': 6 digits, no Google (15 minutes).
alter table public.patient_link_codes add column if not exists kind text not null default 'link'
  check (kind in ('link', 'sign_in'));
