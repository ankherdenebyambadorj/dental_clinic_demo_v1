-- Step 2E: website media.

-- Photos the admin uploads for the website: the gallery and app screenshots. The server stores
-- a resized copy and a small thumbnail in the public branding bucket. Removing hides a photo.
create table if not exists public.site_images (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('gallery', 'app')),
  path text not null,
  thumb_path text not null,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  caption text not null default '' check (char_length(caption) <= 80),
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references public.staff (id)
);
create index if not exists site_images_kind_idx on public.site_images (kind, created_at) where removed_at is null;

-- A patient's recorded consent to show their before and after photos on the website.
-- Withdrawing it hides every result of that patient at once.
create table if not exists public.patient_photo_consents (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  given_at timestamptz not null default now(),
  recorded_by uuid not null references public.staff (id),
  withdrawn_at timestamptz,
  withdrawn_by uuid references public.staff (id)
);
create unique index if not exists patient_photo_consents_one_active
  on public.patient_photo_consents (patient_id) where withdrawn_at is null;

-- Before and after pairs the admin picked for the website. Copies of the photos are made public;
-- the originals stay private. Removing hides the pair with a reason.
create table if not exists public.site_results (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  before_file_id uuid not null references public.files (id),
  after_file_id uuid not null references public.files (id),
  before_path text not null,
  after_path text not null,
  title text not null check (char_length(title) between 2 and 80),
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references public.staff (id),
  remove_reason text
);

do $$
declare
  t text;
begin
  foreach t in array array['site_images', 'patient_photo_consents', 'site_results'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;
