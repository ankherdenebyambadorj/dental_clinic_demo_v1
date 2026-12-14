-- Step 3E: family links (a parent sees a child's records) and ratings after a visit.

-- Only staff link a child to a parent. A link is ended with a reason, never deleted.
create table if not exists public.family_links (
  id uuid primary key default gen_random_uuid(),
  parent_patient_id uuid not null references public.patients (id),
  child_patient_id uuid not null references public.patients (id),
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  ended_by uuid references public.staff (id),
  end_reason text,
  check (parent_patient_id <> child_patient_id),
  check ((ended_at is null) = (end_reason is null))
);
create unique index if not exists family_links_active_idx
  on public.family_links (parent_patient_id, child_patient_id) where ended_at is null;
create index if not exists family_links_child_idx on public.family_links (child_patient_id);

-- One rating per finished visit, by the patient. Publishing needs the patient's consent
-- (and, on the website, the admin's approval).
create table if not exists public.visit_ratings (
  visit_id uuid primary key references public.visits (id),
  patient_id uuid not null references public.patients (id),
  doctor_id uuid not null references public.staff (id),
  stars smallint not null check (stars between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 1000),
  publish_consent boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists visit_ratings_created_idx on public.visit_ratings (created_at);

-- Shown after a high rating; empty means no link.
alter table public.settings add column if not exists google_review_url text not null default ''
  check (google_review_url = '' or google_review_url ~ '^https://');

do $$
declare
  t text;
begin
  foreach t in array array['family_links', 'visit_ratings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;
