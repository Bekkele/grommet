-- ==========================================================
-- 026: remember which records came from a CARFAX report
-- Run once in the Supabase SQL Editor, then run 026_from_carfax_test.sql.
--
-- The app shows these records with their own report icon instead of
-- the thing's tile. Records typed in or scanned stay false.
-- ==========================================================

alter table public.maintenance_records
  add column from_carfax boolean not null default false;

-- Records already imported: a CARFAX import is the only way one thing
-- gets several records pointing at the same PDF. (A split receipt also
-- shares a file, but puts one record on each thing.)
update public.maintenance_records r
set from_carfax = true
where r.receipt_path ilike '%.pdf'
  and (select count(*) from public.maintenance_records other
       where other.asset_id = r.asset_id
         and other.receipt_path = r.receipt_path) >= 2;

notify pgrst, 'reload schema';
