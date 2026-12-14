-- Step 2D: patient app tools.

-- Instalments: a schedule that splits what an invoice still owes. A new schedule voids the
-- old one with a reason (money records are never deleted).
create table if not exists public.instalment_plans (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id),
  -- Net paid (payments minus refunds) when the schedule was made; later payments count toward it.
  base_paid integer not null check (base_paid >= 0),
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references public.staff (id),
  void_reason text
);
create unique index if not exists instalment_plans_one_active
  on public.instalment_plans (invoice_id) where voided_at is null;

create table if not exists public.instalments (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.instalment_plans (id),
  seq integer not null check (seq between 1 and 12),
  due_date date not null,
  amount integer not null check (amount > 0),
  unique (plan_id, seq)
);

-- One-time link codes: reception gives one to a patient without Google. Only a hash is kept;
-- a code expires and works once.
create table if not exists public.patient_link_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  patient_id uuid not null references public.patients (id),
  created_by uuid not null references public.staff (id),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by_account uuid references public.patient_accounts (id),
  created_at timestamptz not null default now()
);
create index if not exists patient_link_codes_patient_idx on public.patient_link_codes (patient_id);

-- RLS (row level security) on with no policies: only the server reads or writes these tables.
do $$
declare
  t text;
begin
  foreach t in array array['instalment_plans', 'instalments', 'patient_link_codes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;
