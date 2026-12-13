-- ==========================================================
-- 010: let the app delete receipts that aren't attached to a record
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 007 and 009 to have been run first.
--
-- Used when someone cancels the confirm screen: the receipt was
-- already uploaded, so the app deletes it again.
-- A receipt that IS attached to a record can't be deleted this way,
-- so a record never ends up pointing at a missing file.
-- ==========================================================

create policy "Members can delete their household's unattached receipts"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = public.my_household_id()::text
    and not exists (
      select 1 from public.maintenance_records r
      where r.receipt_path = objects.name
    )
  );
