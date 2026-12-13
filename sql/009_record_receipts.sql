-- ==========================================================
-- 009: attach a receipt to a maintenance record
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 004, 005 and 007 to have been run first.
--
-- A record stores the path of its receipt file in the "receipts"
-- storage bucket, e.g. '<household id>/<random id>.jpg'.
-- ==========================================================

alter table public.maintenance_records
  add column receipt_path text;

-- A record may only point to a receipt in its OWN household's folder.
-- "as restrictive" means this rule is added ON TOP of the existing
-- add/edit rules: both must pass, so it can only make things stricter.
create policy "Receipts must be in your household's folder (add)"
  on public.maintenance_records
  as restrictive
  for insert
  to authenticated
  with check (
    receipt_path is null
    or split_part(receipt_path, '/', 1) = public.my_household_id()::text
  );

create policy "Receipts must be in your household's folder (edit)"
  on public.maintenance_records
  as restrictive
  for update
  to authenticated
  using (true)
  with check (
    receipt_path is null
    or split_part(receipt_path, '/', 1) = public.my_household_id()::text
  );

-- So the app sees the new column straight away.
notify pgrst, 'reload schema';
