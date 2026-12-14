-- Step 2C: doctor improvements. Runs after 0001-0010.

-- 2C.5 One note for whichever doctor sees the patient next.
alter table public.patients add column if not exists next_doctor_note text not null default '';
alter table public.patients add column if not exists next_doctor_note_by uuid references public.staff (id);
alter table public.patients add column if not exists next_doctor_note_at timestamptz;

-- 2C.8 Shown on the website doctor card once filled in.
alter table public.staff add column if not exists qualifications text not null default '';
alter table public.staff add column if not exists experience_years integer
  check (experience_years is null or experience_years between 0 and 70);

-- 2C.7 A photo can be marked as "before" or "after" treatment.
alter table public.files add column if not exists photo_kind text check (photo_kind in ('before', 'after'));

-- 2C.2 A doctor tells reception that a free gap can take a patient.
create table if not exists public.free_gap_offers (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.staff (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  dismissed_at timestamptz,
  dismissed_by uuid references public.staff (id),
  created_at timestamptz not null default now()
);
create index if not exists free_gap_offers_open_idx on public.free_gap_offers (ends_at) where dismissed_at is null;

-- 2C.3 A doctor asks to move an appointment to another doctor; reception or admin decides.
create table if not exists public.transfer_requests (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments (id),
  from_doctor_id uuid not null references public.staff (id),
  to_doctor_id uuid not null references public.staff (id),
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid references public.staff (id),
  decided_at timestamptz,
  decision_note text not null default '',
  created_at timestamptz not null default now()
);
create unique index if not exists transfer_requests_one_pending
  on public.transfer_requests (appointment_id) where status = 'pending';

-- RLS (row level security) on with no policies: only the server reads or writes these tables.
do $$
declare
  t text;
begin
  foreach t in array array['free_gap_offers', 'transfer_requests'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;
