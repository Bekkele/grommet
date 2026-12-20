-- ==========================================================
-- 025: leave a record out of spending totals
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- Records get "exclude_from_totals" (off by default). When it's on, the
-- record still shows in history and on the export, but its cost isn't
-- added to Spent (Home, a thing's page) or the export's totals.
-- For example: buying the car itself, when you only want to track upkeep.
-- Row-level security is unchanged: it's a new column on a table whose
-- rules already keep each household to its own records.
-- ==========================================================

alter table public.maintenance_records
  add column exclude_from_totals boolean not null default false;

-- So the app sees the new column straight away.
notify pgrst, 'reload schema';
