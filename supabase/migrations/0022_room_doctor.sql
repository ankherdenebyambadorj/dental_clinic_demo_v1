-- Round 2: each room can be named after its assigned doctor («Болд эмчийн өрөө»); the room name is the fallback.
-- Room status is now read from the appointments (treatment running or free), so the cleaning step is gone.

alter table public.rooms add column if not exists doctor_id uuid references public.staff (id);

-- Finishing a treatment no longer marks the room "cleaning"; free any room left in that state.
update public.rooms set status = 'ready' where status = 'cleaning';
