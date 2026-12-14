-- Step 3F: website extras. Messenger button, map, reviews, FAQ, promotions, blog, English.

alter table public.settings
  add column if not exists messenger_url text not null default ''
    check (messenger_url = '' or messenger_url ~ '^https://m\.me/[A-Za-z0-9._-]+/?$'),
  add column if not exists latitude numeric(9, 6) check (latitude between -90 and 90),
  add column if not exists longitude numeric(9, 6) check (longitude between -180 and 180),
  add column if not exists english_enabled boolean not null default false,
  add column if not exists google_reviews_enabled boolean not null default false,
  -- Optional English versions of the clinic texts shown on the website.
  add column if not exists clinic_name_en text not null default '' check (char_length(clinic_name_en) <= 120),
  add column if not exists clinic_address_en text not null default '' check (char_length(clinic_address_en) <= 300);
alter table public.settings drop constraint if exists settings_location_pair;
alter table public.settings add constraint settings_location_pair check ((latitude is null) = (longitude is null));

-- A rating is shown on the website only with the patient's consent and the admin's approval.
alter table public.visit_ratings
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid references public.staff (id);
alter table public.visit_ratings drop constraint if exists visit_ratings_approval_needs_consent;
alter table public.visit_ratings add constraint visit_ratings_approval_needs_consent
  check (approved_at is null or publish_consent);

-- Website content: switched off when no longer wanted, never deleted.
create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(question) between 1 and 300),
  answer text not null check (char_length(answer) between 1 and 2000),
  question_en text not null default '' check (char_length(question_en) <= 300),
  answer_en text not null default '' check (char_length(answer_en) <= 2000),
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 1000),
  title_en text not null default '' check (char_length(title_en) <= 120),
  body_en text not null default '' check (char_length(body_en) <= 1000),
  -- The last clinic day it is shown; it hides itself the day after.
  ends_on date not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  title text not null check (char_length(title) between 1 and 160),
  excerpt text not null default '' check (char_length(excerpt) <= 300),
  body text not null check (char_length(body) between 1 and 20000),
  title_en text not null default '' check (char_length(title_en) <= 160),
  excerpt_en text not null default '' check (char_length(excerpt_en) <= 300),
  body_en text not null default '' check (char_length(body_en) <= 20000),
  -- Null while a draft; set when the admin publishes.
  published_at timestamptz,
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists posts_published_idx on public.posts (published_at desc) where published_at is not null;

do $$
declare
  t text;
begin
  foreach t in array array['faqs', 'promotions', 'posts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;
