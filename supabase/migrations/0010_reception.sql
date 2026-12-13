-- Step 2B: reception improvements. Runs after 0001-0009.

-- 2B.1 When the patient arrived, for the waiting time on the today list.
alter table public.appointments add column if not exists arrived_at timestamptz;

-- 2B.4 The result of the reminder call, recorded with one tap.
alter table public.appointments add column if not exists call_result text
  check (call_result in ('no_answer', 'coming', 'cancel'));

-- 2B.7 Short-lived links behind the QR code that let a signed-in staff phone add photos to one patient.
-- Only a hash of the token is stored; the link works for its creator only, until it expires.
create table if not exists public.upload_links (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  patient_id uuid not null references public.patients (id),
  visit_id uuid references public.visits (id),
  created_by uuid not null references public.staff (id),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists upload_links_patient_idx on public.upload_links (patient_id);

-- RLS (row level security) on with no policies: only the server reads or writes this table.
alter table public.upload_links enable row level security;
revoke all on table public.upload_links from anon, authenticated;
