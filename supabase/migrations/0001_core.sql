-- Core tables: settings, branches, rooms, staff, invites, doctor schedules.
-- Safe to paste into the Supabase SQL editor. Run files in name order.

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  address text not null default '',
  phone text check (phone is null or phone ~ '^[0-9]{8}$'),
  -- {"mon":["09:00","18:00"], ... "sat":["10:00","15:00"]}; a missing day is closed.
  opening_hours jsonb not null default '{}'::jsonb check (jsonb_typeof(opening_hours) = 'object'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches (id),
  name text not null check (length(trim(name)) > 0),
  status text not null default 'ready' check (status in ('ready', 'cleaning', 'out_of_service')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  email text not null unique check (email = lower(email)),
  full_name text not null default '',
  role text not null check (role in ('admin', 'reception', 'doctor')),
  branch_id uuid references public.branches (id),
  photo_path text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.staff_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  role text not null check (role in ('admin', 'reception', 'doctor')),
  branch_id uuid references public.branches (id),
  full_name text not null default '',
  invited_by uuid references public.staff (id),
  accepted_staff_id uuid references public.staff (id),
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index staff_invites_one_open_per_email
  on public.staff_invites (email) where accepted_at is null and revoked_at is null;

-- One row per doctor and date that differs from the branch hours:
-- a day off, or shorter working hours.
create table public.doctor_schedules (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.staff (id),
  work_date date not null,
  is_day_off boolean not null default false,
  start_time time,
  end_time time,
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (doctor_id, work_date),
  check (is_day_off or (start_time is not null and end_time is not null and end_time > start_time))
);

create table public.settings (
  id boolean primary key default true check (id),
  clinic_name text not null default '',
  clinic_phone text not null default '' check (clinic_phone = '' or clinic_phone ~ '^[0-9]{8}$'),
  clinic_address text not null default '',
  clinic_site_url text not null default '' check (clinic_site_url = '' or clinic_site_url ~ '^https://'),
  -- Path of one image inside the public "branding" Storage bucket.
  clinic_logo text not null default '',
  free_hours integer not null default 24 check (free_hours between 1 and 720),
  lock_hours integer not null default 2 check (lock_hours >= 0),
  max_moves integer not null default 2 check (max_moves between 0 and 20),
  no_show_limit integer not null default 3 check (no_show_limit between 1 and 50),
  no_show_window_days integer not null default 90 check (no_show_window_days between 1 and 365),
  reminder_lead_minutes integer not null default 10 check (reminder_lead_minutes in (5, 10, 15, 30)),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.staff (id),
  check (lock_hours < free_hours)
);
insert into public.settings (id) values (true) on conflict (id) do nothing;
