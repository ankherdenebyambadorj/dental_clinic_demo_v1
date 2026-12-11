-- Staff web app (Prompt 3): allergy, staff phone, weekly doctor hours,
-- stock receipts, logo rules. Safe to paste into the Supabase SQL editor after 0001-0005.

alter table public.patients
  add column if not exists allergy text not null default '';

alter table public.staff
  add column if not exists phone text check (phone is null or phone ~ '^[0-9]{8}$'),
  -- Weekly working hours of a doctor: {"mon":["09:00","18:00"], ...}. A missing day is a day off.
  -- Empty object: the branch opening hours apply.
  add column if not exists work_hours jsonb not null default '{}'::jsonb
    check (jsonb_typeof(work_hours) = 'object');

-- Every stock receipt ("+10") is kept; quantities are never edited without a record.
create table if not exists public.stock_receipts (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials (id),
  qty numeric(12, 2) not null check (qty > 0),
  received_by uuid not null references public.staff (id),
  created_at timestamptz not null default now()
);
create index if not exists stock_receipts_material_idx on public.stock_receipts (material_id, created_at);
alter table public.stock_receipts enable row level security;
revoke all on table public.stock_receipts from anon, authenticated;

create index if not exists patients_phone_lookup_idx on public.patients (phone);

-- Clinic name 2-60 characters once set (an empty name shows "Эмнэлэг").
alter table public.settings
  add constraint settings_clinic_name_length
  check (clinic_name = '' or length(trim(clinic_name)) between 2 and 60);

-- Logo and staff photos: PNG, JPG or WebP up to 1 MB. No SVG.
update storage.buckets
set file_size_limit = 1048576,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
where id = 'branding';
