-- Money, files, access log, audit log, rate limits.
-- Money and medical rows are never deleted: they are voided with a reason.

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  visit_id uuid unique references public.visits (id),
  total integer not null check (total > 0),
  created_by uuid references public.staff (id),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  void_reason text,
  check (voided_at is null or length(trim(coalesce(void_reason, ''))) > 0)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id),
  amount integer not null check (amount > 0),
  method text not null check (method in ('cash', 'card', 'transfer')),
  received_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  void_reason text,
  check (voided_at is null or length(trim(coalesce(void_reason, ''))) > 0)
);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id),
  amount integer not null check (amount > 0),
  reason text not null check (length(trim(reason)) > 0),
  refunded_by uuid not null references public.staff (id),
  created_at timestamptz not null default now()
);

create table public.files (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  visit_id uuid references public.visits (id),
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'application/pdf')),
  size_bytes integer not null check (size_bytes between 1 and 20971520),
  original_name text not null default '',
  shared_with_patient boolean not null default false,
  uploaded_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  void_reason text,
  check (voided_at is null or length(trim(coalesce(void_reason, ''))) > 0)
);

create table public.file_access_log (
  id bigint generated always as identity primary key,
  file_id uuid not null references public.files (id),
  staff_id uuid references public.staff (id),
  patient_account_id uuid references public.patient_accounts (id),
  action text not null check (action in ('view', 'download')),
  created_at timestamptz not null default now(),
  check (num_nonnulls(staff_id, patient_account_id) = 1)
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_kind text not null check (actor_kind in ('staff', 'patient', 'public', 'system')),
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  -- Ids, times and amounts only. No names, phones or medical text.
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_entity_idx on public.audit_log (entity, entity_id);

-- Online booking rate limit. Keys are SHA-256 hashes, never raw IPs or phones.
create table public.rate_limit_hits (
  id bigint generated always as identity primary key,
  bucket text not null,
  key_hash text not null,
  created_at timestamptz not null default now()
);
create index rate_limit_hits_lookup_idx on public.rate_limit_hits (bucket, key_hash, created_at);
