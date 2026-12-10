-- Row Level Security on every table, deny by default.
-- No policies are created, so the anon and authenticated roles see nothing.
-- The server connects with DATABASE_URL as the table owner and the
-- service role key never leaves the server.

do $$
declare
  t text;
begin
  foreach t in array array[
    'branches', 'rooms', 'staff', 'staff_invites', 'doctor_schedules', 'settings',
    'patients', 'patient_accounts', 'services', 'materials', 'service_materials',
    'appointments', 'visits', 'tooth_records', 'treatment_plans', 'treatment_steps',
    'invoices', 'payments', 'refunds', 'files', 'file_access_log', 'audit_log',
    'rate_limit_hits'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Storage buckets. "branding" is public and holds only the clinic logo.
-- "patient-files" is private; the server hands out 5-minute signed links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('branding', 'branding', true, 2097152,
    array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']),
  ('patient-files', 'patient-files', false, 20971520,
    array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do nothing;
