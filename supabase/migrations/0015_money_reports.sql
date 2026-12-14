-- Step 3B: reports, doctor pay, cash closing and QPay (optional, off by default).

-- QPay payments are recorded by the system: no staff member receives them.
alter table public.payments drop constraint if exists payments_method_check;
alter table public.payments add constraint payments_method_check
  check (method in ('cash', 'card', 'transfer', 'qpay'));
alter table public.payments alter column received_by drop not null;
alter table public.payments drop constraint if exists payments_received_by_check;
alter table public.payments add constraint payments_received_by_check
  check (received_by is not null or method = 'qpay');

-- Doctor pay: a whole percent of the doctor's collected revenue plus ₮ per clocked hour.
alter table public.staff add column if not exists commission_percent integer not null default 0
  check (commission_percent between 0 and 100);
alter table public.staff add column if not exists hourly_rate integer not null default 0
  check (hourly_rate between 0 and 1000000);

-- QPay switch (admin settings). Keys live in environment variables only.
alter table public.settings add column if not exists qpay_enabled boolean not null default false;

-- The previous month's report, prepared on the 1st. One row per month; never rewritten.
create table if not exists public.monthly_reports (
  month text primary key check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  data jsonb not null,
  created_at timestamptz not null default now()
);

-- Month-end doctor pay: a saved calculation. A new run replaces nothing: the latest one counts.
create table if not exists public.pay_runs (
  id uuid primary key default gen_random_uuid(),
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  rows jsonb not null,
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now()
);
create index if not exists pay_runs_month_idx on public.pay_runs (month, created_at);

-- Daily cash closing: what reception counted against the system's cash total.
create table if not exists public.cash_closings (
  id uuid primary key default gen_random_uuid(),
  day date not null unique,
  expected integer not null,
  counted integer not null check (counted >= 0),
  difference integer not null,
  reason text not null default '' check (char_length(reason) <= 300),
  closed_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  check (difference = counted - expected),
  check (difference = 0 or char_length(reason) >= 3)
);

-- QPay invoices: one QR per request. The callback is checked against QPay before any payment.
create table if not exists public.qpay_charges (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id),
  amount integer not null check (amount > 0),
  qpay_invoice_id text not null unique,
  qr_text text not null,
  callback_hash text not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'review', 'cancelled')),
  payment_id uuid unique references public.payments (id),
  created_by_kind text not null check (created_by_kind in ('staff', 'patient')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists qpay_charges_invoice_idx on public.qpay_charges (invoice_id, status);

do $$
declare
  t text;
begin
  foreach t in array array['monthly_reports', 'pay_runs', 'cash_closings', 'qpay_charges'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;
