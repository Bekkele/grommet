-- ==========================================================
-- Security test for 009_record_receipts.sql
-- Run in Supabase SQL Editor AFTER 009_record_receipts.sql.
-- Uses two pretend users in separate households, then cleans up.
-- "pass" should be true on every row of the result.
-- ==========================================================

-- ---------- Clean up any leftovers ----------
reset role;
delete from public.households where created_by in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002'
);
delete from auth.users where id in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002'
);

drop table if exists rls_test;
create temp table rls_test (step int, check_name text, expected text, actual text);
grant all on rls_test to authenticated;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'test-a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'test-b@example.com');

set role authenticated;

-- ---------- B: a household ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 0, 'B household id', 'any', public.ensure_household()::text;

-- ---------- A: a car ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select -1, 'A household id', 'any', public.ensure_household()::text;
insert into public.assets (type, make, model, year) values ('vehicle', 'Honda', 'Civic', 2019);

-- 1. A record with a receipt in A's own folder.
insert into public.maintenance_records (asset_id, done_on, description, receipt_path)
select a.id, '2026-11-02', 'Oil change', t.actual || '/receipt-1.jpg'
from public.assets a, rls_test t where t.step = -1;

insert into rls_test select 1, 'A can attach own receipt', 'own folder',
  case when receipt_path like (select actual from rls_test where step = -1) || '/%'
       then 'own folder' else coalesce(receipt_path, 'none') end
from public.maintenance_records;

-- 2. A record with no receipt still works.
insert into public.maintenance_records (asset_id, done_on, description)
select id, '2026-11-03', 'Wiper blades' from public.assets;
insert into rls_test select 2, 'Records without a receipt still save', '2',
  count(*)::text from public.maintenance_records;

-- 3. A tries to attach a receipt from B's folder (new record).
do $$
begin
  insert into public.maintenance_records (asset_id, done_on, description, receipt_path)
  select a.id, '2026-11-04', 'Sneaky', t.actual || '/b-receipt.jpg'
  from public.assets a, rls_test t where t.step = 0;
  insert into rls_test values (3, 'A cannot attach B''s receipt (add)', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (3, 'A cannot attach B''s receipt (add)', 'blocked', 'blocked');
end $$;

-- 4. ...or by editing an existing record.
do $$
begin
  update public.maintenance_records
  set receipt_path = (select actual from rls_test where step = 0) || '/b-receipt.jpg'
  where description = 'Wiper blades';
  if found then
    insert into rls_test values (4, 'A cannot attach B''s receipt (edit)', 'blocked', 'allowed');
  else
    insert into rls_test values (4, 'A cannot attach B''s receipt (edit)', 'blocked', 'blocked');
  end if;
exception when others then
  insert into rls_test values (4, 'A cannot attach B''s receipt (edit)', 'blocked', 'blocked');
end $$;

-- 5. Editing other fields of a record with a receipt still works.
with changed as (
  update public.maintenance_records set notes = 'Synthetic'
  where description = 'Oil change' returning 1
)
insert into rls_test select 5, 'A can still edit a record with a receipt', '1',
  count(*)::text from changed;

-- ---------- B ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 6, 'B cannot see A''s records or receipt paths', '0',
  count(*)::text from public.maintenance_records;

-- ---------- Clean up ----------
reset role;
reset request.jwt.claims;
delete from public.households where created_by in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002'
);
delete from auth.users where id in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002'
);

-- ---------- Results ----------
select step, check_name, expected, actual,
       (expected = 'any' or expected = actual) as pass
from rls_test
where step > 0
order by step;
