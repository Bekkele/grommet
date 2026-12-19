-- ==========================================================
-- 023: where a vehicle was serviced
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- Records get an optional "location": the shop's city and province,
-- e.g. "Boisbriand, QC". The app shows and saves it on vehicle records
-- only. Receipt scans and CARFAX imports fill it in.
-- Row-level security is unchanged: it's a new column on a table whose
-- rules already keep each household to its own records.
-- ==========================================================

alter table public.maintenance_records
  add column location text
  check (location is null or char_length(location) between 1 and 100);

-- So the app sees the new column straight away.
notify pgrst, 'reload schema';
