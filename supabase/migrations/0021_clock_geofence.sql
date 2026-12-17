-- Round 2: attendance only at the clinic. Each branch has a clock-in point and radius (default 100 m).
-- The server checks the distance; only inside/outside, the time and the accuracy are kept, never coordinates.

alter table public.branches
  add column if not exists clock_latitude numeric(9, 6) check (clock_latitude between -90 and 90),
  add column if not exists clock_longitude numeric(9, 6) check (clock_longitude between -180 and 180),
  add column if not exists clock_radius_m integer not null default 100 check (clock_radius_m between 20 and 2000);
alter table public.branches drop constraint if exists branches_clock_location_pair;
alter table public.branches add constraint branches_clock_location_pair
  check ((clock_latitude is null) = (clock_longitude is null));

alter table public.time_entries
  add column if not exists branch_id uuid references public.branches (id),
  -- Reported accuracy of the browser location, in whole metres.
  add column if not exists in_accuracy_m integer check (in_accuracy_m >= 0),
  add column if not exists out_accuracy_m integer check (out_accuracy_m >= 0),
  -- A shift left open is closed at the branch closing time and flagged.
  add column if not exists auto_closed boolean not null default false,
  -- The admin's correction of «Ирцийн цаг», with a reason.
  add column if not exists corrected_by uuid references public.staff (id),
  add column if not exists corrected_at timestamptz,
  add column if not exists correction_reason text check (char_length(correction_reason) <= 300);
