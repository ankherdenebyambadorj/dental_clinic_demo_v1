-- Step 3A: team and front desk.

-- Announcements: the admin posts to all staff. Reads are recorded; removing hides a post.
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 120),
  body text not null check (char_length(body) between 1 and 4000),
  pinned boolean not null default false,
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references public.staff (id)
);
create table if not exists public.announcement_reads (
  announcement_id uuid not null references public.announcements (id),
  staff_id uuid not null references public.staff (id),
  read_at timestamptz not null default now(),
  primary key (announcement_id, staff_id)
);

-- Notes to a named staff member about a patient (optionally an appointment or a file).
-- Files are linked by id, never copied. Notes are never deleted.
create table if not exists public.staff_notes (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  appointment_id uuid references public.appointments (id),
  file_id uuid references public.files (id),
  to_staff_id uuid not null references public.staff (id),
  body text not null check (char_length(body) between 1 and 1000),
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists staff_notes_to_idx on public.staff_notes (to_staff_id, read_at);
create index if not exists staff_notes_patient_idx on public.staff_notes (patient_id, created_at);

-- Leave and shift swap requests. Approving one closes that day's booking slots.
create table if not exists public.staff_requests (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id),
  kind text not null check (kind in ('leave', 'swap')),
  work_date date not null,
  swap_staff_id uuid references public.staff (id),
  reason text not null check (char_length(reason) between 2 and 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by uuid references public.staff (id),
  decided_at timestamptz,
  decide_note text not null default '',
  created_at timestamptz not null default now(),
  check ((kind = 'swap') = (swap_staff_id is not null))
);
create unique index if not exists staff_requests_one_open
  on public.staff_requests (staff_id, work_date) where status in ('pending', 'approved');

-- Clock in and out. At most one open entry per person.
create table if not exists public.time_entries (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id),
  clock_in timestamptz not null,
  clock_out timestamptz,
  check (clock_out is null or clock_out > clock_in)
);
create unique index if not exists time_entries_one_open on public.time_entries (staff_id) where clock_out is null;
create index if not exists time_entries_staff_idx on public.time_entries (staff_id, clock_in);

-- Waiting room TV links. Only a hash of the token is kept; a link can be revoked.
create table if not exists public.tv_links (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  branch_id uuid not null references public.branches (id),
  label text not null default '' check (char_length(label) <= 60),
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references public.staff (id)
);

do $$
declare
  t text;
begin
  foreach t in array array['announcements', 'announcement_reads', 'staff_notes', 'staff_requests',
                           'time_entries', 'tv_links'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;
