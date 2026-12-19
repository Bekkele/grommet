-- ==========================================================
-- Security test for 023_record_location.sql
-- Run in Supabase SQL Editor AFTER 023_record_location.sql.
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

-- ---------- A: a car and a record with a location ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, make, model, year) values ('vehicle', 'Subaru', 'Outback', 2020);
insert into public.maintenance_records (asset_id, done_on, description, shop, location)
select id, '2026-11-02', 'Oil change', 'Subaru Rive-Nord', 'Boisbriand, QC' from public.assets;

insert into rls_test select 1, 'A sees own location', 'Boisbriand, QC',
  (select location from public.maintenance_records);

update public.maintenance_records set location = 'Laval, QC';
insert into rls_test select 2, 'A can change it', 'Laval, QC',
  (select location from public.maintenance_records);

do $$ begin
  update public.maintenance_records set location = repeat('x', 101);
  insert into rls_test values (3, 'Over 100 characters is refused', 'refused', 'saved');
exception when check_violation then
  insert into rls_test values (3, 'Over 100 characters is refused', 'refused', 'refused');
end $$;

do $$ begin
  update public.maintenance_records set location = '';
  insert into rls_test values (4, 'An empty location is refused (use null)', 'refused', 'saved');
exception when check_violation then
  insert into rls_test values (4, 'An empty location is refused (use null)', 'refused', 'refused');
end $$;

-- ---------- B, another household ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 5, 'B can''t see A''s records', '0',
  (select count(*)::text from public.maintenance_records);

update public.maintenance_records set location = 'Hacked';
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 6, 'B can''t change A''s location', 'Laval, QC',
  (select location from public.maintenance_records);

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
