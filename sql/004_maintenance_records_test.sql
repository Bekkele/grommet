-- ==========================================================
-- Security test for 004_maintenance_records.sql
-- Run in Supabase SQL Editor AFTER 004_maintenance_records.sql.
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

-- ---------- A adds an asset and a record ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();

insert into public.assets (type, make, model, year) values ('vehicle', 'Honda', 'Civic', 2019);
insert into rls_test select 1, 'A asset id', 'any', id::text from public.assets;

insert into public.maintenance_records (asset_id, done_on, description, cost, shop, mileage_km)
select actual::uuid, '2026-11-02', 'Oil change', 89.99, 'Canadian Tire', 84500
from rls_test where step = 1;

insert into rls_test select 2, 'A sees own record', '1', count(*)::text from public.maintenance_records;

-- A negative cost should be rejected.
do $$
begin
  insert into public.maintenance_records (asset_id, done_on, description, cost)
  values ((select actual::uuid from rls_test where step = 1), '2026-11-02', 'Refund?', -5);
  insert into rls_test values (3, 'Negative cost is rejected', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (3, 'Negative cost is rejected', 'blocked', 'blocked');
end $$;

-- ---------- B (different household) ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();

insert into rls_test select 4, 'B cannot see A''s records', '0', count(*)::text from public.maintenance_records;

-- B tries to add a record to A's asset.
do $$
begin
  insert into public.maintenance_records (asset_id, done_on, description)
  values ((select actual::uuid from rls_test where step = 1), '2026-11-03', 'Sneaky');
  insert into rls_test values (5, 'B cannot add a record to A''s asset', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (5, 'B cannot add a record to A''s asset', 'blocked', 'blocked');
end $$;

with changed as (update public.maintenance_records set notes = 'hacked' returning 1)
insert into rls_test select 6, 'B cannot edit A''s records', '0', count(*)::text from changed;

with removed as (delete from public.maintenance_records returning 1)
insert into rls_test select 7, 'B cannot delete A''s records', '0', count(*)::text from removed;

-- ---------- A deletes the asset: its records go too ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 8, 'A''s record still there after B''s attempts', '1',
  count(*)::text from public.maintenance_records;

delete from public.assets;
insert into rls_test select 9, 'Deleting the asset deleted its records', '0',
  count(*)::text from public.maintenance_records;

-- ---------- Signed-out visitor ----------
reset role;
insert into rls_test select 10, 'Signed-out visitor can read records', 'false',
  has_table_privilege('anon', 'public.maintenance_records', 'select')::text;

-- ---------- Clean up ----------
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
order by step;
