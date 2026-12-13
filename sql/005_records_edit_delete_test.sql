-- ==========================================================
-- Security test for 005_records_edit_delete.sql
-- Run in Supabase SQL Editor AFTER 005_records_edit_delete.sql.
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

-- ---------- B: a household with one asset ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, name) values ('other', 'B''s bike');
insert into rls_test select 1, 'B asset id', 'any', id::text from public.assets;

-- ---------- A: a car, a furnace and two records ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, make, model, year) values ('vehicle', 'Honda', 'Civic', 2019);
insert into public.assets (type, name) values ('home', 'Furnace');

insert into public.maintenance_records (asset_id, done_on, description, mileage_km)
select id, '2026-11-02', 'Oil change', 84500 from public.assets where type = 'vehicle';
insert into public.maintenance_records (asset_id, done_on, description)
select id, '2026-10-01', 'Filter change' from public.assets where type = 'home';

insert into rls_test select 2, 'A has 2 records', '2', count(*)::text from public.maintenance_records;

-- Mileage on a furnace record should be rejected (new record).
do $$
begin
  insert into public.maintenance_records (asset_id, done_on, description, mileage_km)
  select id, '2026-10-02', 'Odd', 100 from public.assets where type = 'home';
  insert into rls_test values (3, 'Mileage on non-vehicle record (add) is rejected', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (3, 'Mileage on non-vehicle record (add) is rejected', 'blocked', 'blocked');
end $$;

-- ...and when editing an existing record.
do $$
begin
  update public.maintenance_records set mileage_km = 100 where description = 'Filter change';
  insert into rls_test values (4, 'Mileage on non-vehicle record (edit) is rejected', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (4, 'Mileage on non-vehicle record (edit) is rejected', 'blocked', 'blocked');
end $$;

-- ---------- B tries to edit and delete A's records ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';

with changed as (update public.maintenance_records set notes = 'hacked' returning 1)
insert into rls_test select 5, 'B cannot edit A''s records', '0', count(*)::text from changed;

with removed as (delete from public.maintenance_records returning 1)
insert into rls_test select 6, 'B cannot delete A''s records', '0', count(*)::text from removed;

-- ---------- A edits and deletes own records ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

with changed as (
  update public.maintenance_records set cost = 89.99, mileage_km = 84600
  where description = 'Oil change' returning 1
)
insert into rls_test select 7, 'A can edit own vehicle record (with mileage)', '1', count(*)::text from changed;

-- A tries to move a record onto B's asset. (Mileage is cleared so the
-- mileage rule doesn't step in: we want to see the security rule block it.)
do $$
begin
  update public.maintenance_records
  set asset_id = (select actual::uuid from rls_test where step = 1), mileage_km = null
  where description = 'Oil change';
  insert into rls_test values (8, 'A cannot move a record to another household''s asset', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (8, 'A cannot move a record to another household''s asset', 'blocked', 'blocked');
end $$;

with removed as (delete from public.maintenance_records where description = 'Filter change' returning 1)
insert into rls_test select 9, 'A can delete own record', '1', count(*)::text from removed;

insert into rls_test select 10, 'A has 1 record left', '1', count(*)::text from public.maintenance_records;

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
order by step;
