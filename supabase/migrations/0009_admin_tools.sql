-- Admin improvements (step 2A). Safe to paste into the Supabase SQL editor after 0001-0007.

-- 2A.3 Price history: one row per price change of a service.
create table if not exists public.service_price_history (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id),
  old_price integer not null check (old_price >= 0),
  new_price integer not null check (new_price >= 0),
  changed_by uuid not null references public.staff (id),
  changed_at timestamptz not null default now()
);
create index if not exists service_price_history_service_idx
  on public.service_price_history (service_id, changed_at);

-- 2A.3 Bundles: several services sold together at one price.
create table if not exists public.service_bundles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  price integer not null check (price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.service_bundle_items (
  bundle_id uuid not null references public.service_bundles (id),
  service_id uuid not null references public.services (id),
  primary key (bundle_id, service_id)
);

-- An invoice for a bundle has no visit: it names the bundle instead.
alter table public.invoices
  add column if not exists bundle_id uuid references public.service_bundles (id);

-- 2A.4 Supplier and unit cost (whole tugriks per unit) of each material.
alter table public.materials
  add column if not exists supplier text not null default '' check (length(supplier) <= 120),
  add column if not exists unit_cost integer not null default 0 check (unit_cost >= 0);

-- 2A.5 Optional second-admin approval for large refunds (off by default).
-- 2A.7 Social links and clinic-wide opening hours shown on the website.
alter table public.settings
  add column if not exists refund_approval_enabled boolean not null default false,
  add column if not exists refund_approval_threshold integer not null default 0
    check (refund_approval_threshold >= 0),
  add column if not exists facebook_url text not null default ''
    check (facebook_url = '' or facebook_url ~ '^https://'),
  add column if not exists instagram_url text not null default ''
    check (instagram_url = '' or instagram_url ~ '^https://'),
  add column if not exists opening_hours jsonb not null default '{}'::jsonb
    check (jsonb_typeof(opening_hours) = 'object');

create table if not exists public.refund_requests (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id),
  amount integer not null check (amount > 0),
  reason text not null check (length(trim(reason)) > 0),
  requested_by uuid not null references public.staff (id),
  requested_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid references public.staff (id),
  decided_at timestamptz,
  decision_note text not null default '',
  refund_id uuid references public.refunds (id),
  check (status = 'pending' or (decided_by is not null and decided_at is not null)),
  check (decided_by is null or decided_by <> requested_by)
);
create index if not exists refund_requests_status_idx on public.refund_requests (status, requested_at);

-- 2A.6 Who deactivated a staff member and when. The row and its history stay.
alter table public.staff
  add column if not exists deactivated_at timestamptz,
  add column if not exists deactivated_by uuid references public.staff (id);

-- 2A.8 Public holidays: the whole clinic (all branches, all doctors) is closed.
create table if not exists public.clinic_holidays (
  day date primary key,
  name text not null check (length(trim(name)) between 1 and 80),
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now()
);

-- 2A.9 Booking rule changes with an "effective from" date, applied on that date.
create table if not exists public.booking_rule_changes (
  id uuid primary key default gen_random_uuid(),
  effective_from date not null,
  free_hours integer not null check (free_hours between 1 and 720),
  lock_hours integer not null check (lock_hours >= 0),
  max_moves integer not null check (max_moves between 0 and 20),
  no_show_limit integer not null check (no_show_limit between 1 and 50),
  no_show_window_days integer not null check (no_show_window_days between 1 and 365),
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  applied_at timestamptz,
  cancelled_at timestamptz,
  check (lock_hours < free_hours)
);
create index if not exists booking_rule_changes_due_idx on public.booking_rule_changes (effective_from);

do $$
declare
  t text;
begin
  foreach t in array array[
    'service_price_history', 'service_bundles', 'service_bundle_items', 'refund_requests',
    'clinic_holidays', 'booking_rule_changes'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;
