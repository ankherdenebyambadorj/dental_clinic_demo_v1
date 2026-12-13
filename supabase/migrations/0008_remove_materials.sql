-- Step 1B: the clinic system has no materials or inventory.
-- WARNING: running this deletes every stored material, service-material link and stock receipt.
-- Dropping the tables also drops their row level security policies and indexes.
-- Audit records that mention materials stay as history.
drop table if exists public.stock_receipts;
drop table if exists public.service_materials;
drop table if exists public.materials;
