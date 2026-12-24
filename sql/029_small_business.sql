-- ==========================================================
-- 029: Small business as a thing type
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Run it BEFORE publishing the app change: the app sends the new
-- columns when saving any thing.
--
-- How it works:
--   * Things can now also be "business", for tracking what a small
--     business spends. It needs a name, like every type except
--     vehicle (the existing home_and_other_need_name rule).
--   * Two optional columns:
--       gst_number      the GST/HST number, as typed (up to 30 characters)
--       year_end_month  the month its fiscal year ends, 1 to 12
--   * Mileage stays vehicle-only (the trigger from 005 refuses it).
--   * Nothing about who can see what changes: the same household
--     rules apply to every type and every column.
-- ==========================================================

alter table public.assets drop constraint assets_type_check;
alter table public.assets add constraint assets_type_check
  check (type in ('vehicle', 'home', 'other', 'hobby', 'pet', 'electronics', 'medical', 'business'));

alter table public.assets
  add column gst_number      text,
  add column year_end_month  smallint;

alter table public.assets
  add constraint gst_number_length check (gst_number is null or char_length(gst_number) <= 30),
  add constraint year_end_month_valid check (year_end_month is null or year_end_month between 1 and 12);

notify pgrst, 'reload schema';
