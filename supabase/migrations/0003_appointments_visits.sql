-- Appointments (no overlaps), visits, tooth chart and treatment plans.

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches (id),
  room_id uuid not null references public.rooms (id),
  doctor_id uuid not null references public.staff (id),
  patient_id uuid not null references public.patients (id),
  service_id uuid not null references public.services (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'requested'
    check (status in ('requested', 'confirmed', 'arrived', 'in_treatment', 'done', 'cancelled')),
  source text not null check (source in ('staff', 'online', 'patient')),
  late_cancel boolean not null default false,
  no_show boolean not null default false,
  move_count integer not null default 0 check (move_count >= 0),
  cancel_reason text,
  cancelled_by text check (cancelled_by in ('patient', 'staff')),
  cancelled_at timestamptz,
  -- Flagged for reception after repeated no-shows or late cancels.
  needs_review boolean not null default false,
  -- Staff changed it: reception must call the patient.
  inform_needed boolean not null default false,
  -- Set when staff cancel or move it, so the patient app can show the change.
  staff_changed_at timestamptz,
  called_at timestamptz,
  snoozed_until timestamptz,
  created_by uuid references public.staff (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  constraint appointments_no_doctor_overlap exclude using gist (
    doctor_id with =, tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status <> 'cancelled'),
  constraint appointments_no_room_overlap exclude using gist (
    room_id with =, tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status <> 'cancelled'),
  constraint appointments_no_patient_overlap exclude using gist (
    patient_id with =, tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status <> 'cancelled')
);
create index appointments_starts_at_idx on public.appointments (starts_at);
create index appointments_patient_idx on public.appointments (patient_id);

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique references public.appointments (id),
  patient_id uuid not null references public.patients (id),
  doctor_id uuid not null references public.staff (id),
  status text not null default 'in_progress' check (status in ('in_progress', 'done')),
  -- Staff only. Never shown to the patient.
  internal_note text not null default '',
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create table public.tooth_records (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  visit_id uuid references public.visits (id),
  -- FDI numbering: permanent 11-48, primary 51-85.
  tooth smallint not null check (
    (tooth / 10 between 1 and 4 and tooth % 10 between 1 and 8)
    or (tooth / 10 between 5 and 8 and tooth % 10 between 1 and 5)
  ),
  surface text not null default '',
  condition text not null check (length(trim(condition)) > 0),
  note text not null default '',
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  void_reason text,
  check (voided_at is null or length(trim(coalesce(void_reason, ''))) > 0)
);

create table public.treatment_plans (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  doctor_id uuid not null references public.staff (id),
  title text not null,
  status text not null default 'draft' check (status in ('draft', 'active', 'done', 'cancelled')),
  created_at timestamptz not null default now()
);

create table public.treatment_steps (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.treatment_plans (id),
  service_id uuid references public.services (id),
  tooth smallint,
  seq integer not null default 1,
  status text not null default 'planned' check (status in ('planned', 'done', 'cancelled')),
  price integer not null default 0 check (price >= 0),
  note text not null default '',
  created_at timestamptz not null default now()
);
