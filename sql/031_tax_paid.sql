-- ==========================================================
-- 031: sales tax paid on business expenses
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Run it BEFORE publishing the app change: the app sends the new
-- columns when saving any record.
--
-- Records get two optional amounts, in dollars:
--   gst_paid  GST or HST paid
--   qst_paid  QST paid (Quebec)
-- They're part of what was paid, not extra. The app shows and saves
-- them on small business expenses only. Receipt scans fill them in.
-- Row-level security is unchanged: these are new columns on a table
-- whose rules already decide who sees each record.
-- ==========================================================

alter table public.maintenance_records
  add column gst_paid numeric(10,2) check (gst_paid >= 0),
  add column qst_paid numeric(10,2) check (qst_paid >= 0);

-- So the app sees the new columns straight away.
notify pgrst, 'reload schema';
