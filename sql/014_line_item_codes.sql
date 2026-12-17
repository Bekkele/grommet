-- ==========================================================
-- 014: A part or item number on each line item
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 011 to have been run first.
--
-- Receipts often print a code with the product name, e.g.
--   "15208AA21A ELEM CP-OIL FLTR".
-- The name ("ELEM CP-OIL FLTR") stays in description, and the
-- code ("15208AA21A") goes here. It's optional.
--
-- No new security rules: the line item policies from 011 already
-- cover every column, so only your household sees or edits it.
-- ==========================================================

alter table public.record_line_items
  add column item_code text,
  add constraint line_item_code_length check (item_code is null or length(item_code) <= 100);

-- So the app sees the new column straight away.
notify pgrst, 'reload schema';
