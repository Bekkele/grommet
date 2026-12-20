-- ==========================================================
-- Security test for 026_from_carfax.sql
-- Run in Supabase SQL Editor AFTER 026_from_carfax.sql.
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

-- ---------- A: a car with a typed record and an imported one ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, make, model, year) values ('vehicle', 'Subaru', 'Outback', 2020);
insert into public.maintenance_records (asset_id, done_on, description)
select id, '2026-11-02', 'Oil change' from public.assets;
insert into public.maintenance_records (asset_id, done_on, description, from_carfax)
select id, '2024-05-10', 'Tires rotated', true from public.assets;

insert into rls_test select 1, 'New records aren''t CARFAX by default', 'false',
  (select from_carfax::text from public.maintenance_records where description = 'Oil change');

insert into rls_test select 2, 'An import can mark its records', 'true',
  (select from_carfax::text from public.maintenance_records where description = 'Tires rotated');

do $$ begin
  update public.maintenance_records set from_carfax = null;
  insert into rls_test values (3, 'Empty (null) is refused', 'refused', 'saved');
exception when not_null_violation then
  insert into rls_test values (3, 'Empty (null) is refused', 'refused', 'refused');
end $$;

-- ---------- B, another household ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 4, 'B can''t see A''s records', '0',
  (select count(*)::text from public.maintenance_records);

update public.maintenance_records set from_carfax = true;
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 5, 'B can''t change A''s records', 'false',
  (select from_carfax::text from public.maintenance_records where description = 'Oil change');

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
select step, check_name, expected, actual, (expected = actual) as pass
from rls_test
order by step;
