-- Step 3D: note templates per service, prescriptions, optional DICOM X-rays.

-- One note template per service, set by the admin. Each doctor may keep an own version.
alter table public.services add column if not exists note_template text not null default ''
  check (char_length(note_template) <= 4000);

create table if not exists public.doctor_note_templates (
  doctor_id uuid not null references public.staff (id),
  service_id uuid not null references public.services (id),
  text text not null check (char_length(text) between 1 and 4000),
  updated_at timestamptz not null default now(),
  primary key (doctor_id, service_id)
);

-- Prescriptions are medical records: never deleted, voided with a reason.
create table if not exists public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.visits (id),
  patient_id uuid not null references public.patients (id),
  doctor_id uuid not null references public.staff (id),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 20),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  void_reason text,
  check ((voided_at is null) = (void_reason is null))
);
create index if not exists prescriptions_visit_idx on public.prescriptions (visit_id);

-- DICOM X-rays: off by default; JPG/PNG upload stays the normal way.
alter table public.settings add column if not exists dicom_enabled boolean not null default false;

alter table public.files drop constraint if exists files_mime_type_check;
alter table public.files add constraint files_mime_type_check
  check (mime_type in ('image/jpeg', 'image/png', 'application/pdf', 'application/dicom'));

update storage.buckets
  set allowed_mime_types = array['image/jpeg', 'image/png', 'application/pdf', 'application/dicom']
  where id = 'patient-files';

do $$
declare
  t text;
begin
  foreach t in array array['doctor_note_templates', 'prescriptions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;
