-- ==========================================================
-- Security test for 025_exclude_from_totals.sql
-- Run in Supabase SQL Editor AFTER 025_exclude_from_totals.sql.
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

-- ---------- A: a car, its purchase and an oil change ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, make, model, year) values ('vehicle', 'Subaru', 'Outback', 2020);
insert into public.maintenance_records (asset_id, done_on, description, cost)
select id, '2026-11-02', 'Oil change', 89.50 from public.assets;
insert into public.maintenance_records (asset_id, done_on, description, cost, exclude_from_totals)
select id, '2026-01-15', 'Bought the car', 30000, true from public.assets;

insert into rls_test select 1, 'New records are counted by default', 'false',
  (select exclude_from_totals::text from public.maintenance_records where description = 'Oil change');

insert into rls_test select 2, 'A record can be saved as left out', 'true',
  (select exclude_from_totals::text from public.maintenance_records where description = 'Bought the car');

update public.maintenance_records set exclude_from_totals = true where description = 'Oil change';
insert into rls_test select 3, 'A can switch it on later', 'true',
  (select exclude_from_totals::text from public.maintenance_records where description = 'Oil change');
update public.maintenance_records set exclude_from_totals = false where description = 'Oil change';

do $$ begin
  update public.maintenance_records set exclude_from_totals = null;
  insert into rls_test values (4, 'Empty (null) is refused', 'refused', 'saved');
exception when not_null_violation then
  insert into rls_test values (4, 'Empty (null) is refused', 'refused', 'refused');
end $$;

-- ---------- B, another household ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 5, 'B can''t see A''s records', '0',
  (select count(*)::text from public.maintenance_records);

update public.maintenance_records set exclude_from_totals = true;
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 6, 'B can''t change A''s records', 'false',
  (select exclude_from_totals::text from public.maintenance_records where description = 'Oil change');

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
