-- Patients, patient app accounts, services and stock.

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) > 0),
  phone text not null check (phone ~ '^[0-9]{8}$'),
  birth_date date,
  -- Staff only. Never shown to the patient.
  internal_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index patients_phone_idx on public.patients (phone);

create table public.patient_accounts (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique,
  email text not null default '',
  phone text not null check (phone ~ '^[0-9]{8}$'),
  full_name text not null default '',
  status text not null default 'pending' check (status in ('pending', 'linked', 'rejected')),
  patient_id uuid references public.patients (id),
  reviewed_by uuid references public.staff (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (status <> 'linked' or patient_id is not null)
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  minutes integer not null check (minutes between 5 and 480),
  price integer not null check (price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  unit text not null,
  qty numeric(12, 2) not null default 0 check (qty >= 0),
  min_qty numeric(12, 2) not null default 0 check (min_qty >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.service_materials (
  service_id uuid not null references public.services (id),
  material_id uuid not null references public.materials (id),
  qty numeric(12, 2) not null check (qty > 0),
  primary key (service_id, material_id)
);
