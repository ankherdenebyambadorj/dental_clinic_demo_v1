-- Step 3C: SMS reminders and web push (optional, off by default).

alter table public.settings add column if not exists sms_enabled boolean not null default false;
alter table public.settings add column if not exists sms_template text not null
  default 'Сайн байна уу, {нэр}. Таныг {огноо}-ны {цаг}-д {эмнэлэг} хүлээж байна. Өөрчлөх бол {утас}.'
  check (char_length(sms_template) between 10 and 300);
alter table public.settings add column if not exists sms_send_time text not null default '10:00'
  check (sms_send_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
-- Price of one SMS part in whole tugriks, for the monthly cost.
alter table public.settings add column if not exists sms_price integer not null default 0
  check (sms_price between 0 and 10000);
alter table public.settings add column if not exists push_enabled boolean not null default false;
alter table public.settings add column if not exists push_lead_minutes integer not null default 120
  check (push_lead_minutes between 15 and 1440);

-- The patient (or reception for them) can turn SMS reminders off.
alter table public.patients add column if not exists sms_opt_out boolean not null default false;

-- One row per reminder, written before sending, so a reminder is never sent twice.
-- No message text is stored: it holds the patient's name.
create table if not exists public.sms_log (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments (id),
  patient_id uuid not null references public.patients (id),
  kind text not null default 'reminder_1d' check (kind in ('reminder_1d')),
  segments integer not null check (segments >= 0),
  price integer not null check (price >= 0),
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  provider_id text not null default '',
  created_at timestamptz not null default now(),
  unique (appointment_id, kind)
);
create index if not exists sms_log_created_idx on public.sms_log (created_at);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  patient_account_id uuid not null references public.patient_accounts (id),
  endpoint text not null unique check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table if not exists public.push_log (
  appointment_id uuid not null references public.appointments (id),
  kind text not null default 'soon' check (kind in ('soon')),
  sent integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (appointment_id, kind)
);

do $$
declare
  t text;
begin
  foreach t in array array['sms_log', 'push_subscriptions', 'push_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;
