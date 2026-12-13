-- ==========================================================
-- 007: Private storage bucket for receipt files
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 001_households.sql to have been run first.
--
-- Files are saved as  receipts/<household id>/<random id>.jpg (or .pdf)
-- The first folder is the household id, and the security rules
-- below only let you reach files in YOUR household's folder.
-- ==========================================================

-- The bucket. "public = false" means there are no public links:
-- every request has to pass the security rules.
-- The app turns every photo into a JPG, so only JPGs and PDFs are
-- allowed, up to 10 MB each.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 10485760, array['image/jpeg', 'application/pdf']);


-- ---------- Security rules ----------
-- storage.foldername(name) splits a path into folders, so
-- (storage.foldername(name))[1] is the first folder: the household id.

-- See (download) your household's receipts.
create policy "Members can view their household's receipts"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = public.my_household_id()::text
  );

-- Upload receipts, but only into your household's folder.
create policy "Members can upload to their household's receipts"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = public.my_household_id()::text
  );

-- No update or delete rules yet: uploaded receipts can't be
-- replaced or removed until we build that.
