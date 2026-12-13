-- ==========================================================
-- Security test for 002_assets.sql
-- Run in Supabase SQL Editor AFTER 002_assets.sql.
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

-- ---------- User A adds an asset ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 1, 'A household id', 'any', public.ensure_household()::text;

insert into public.assets (type, make, model, year, mileage_km)
values ('vehicle', 'Honda', 'Civic', 2019, 84500);

insert into rls_test select 2, 'A sees own asset', '1', count(*)::text from public.assets;
insert into rls_test select 3, 'Asset got A''s household automatically', 'true',
  ((select household_id::text from public.assets limit 1) = (select actual from rls_test where step = 1))::text;

-- A vehicle with no make should be rejected.
do $$
begin
  insert into public.assets (type, model, year) values ('vehicle', 'Civic', 2019);
  insert into rls_test values (4, 'Vehicle without make is rejected', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (4, 'Vehicle without make is rejected', 'blocked', 'blocked');
end $$;

-- ---------- User B (different household) ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();

insert into rls_test select 5, 'B cannot see A''s asset', '0', count(*)::text from public.assets;

-- B tries to add an asset into A's household.
do $$
begin
  insert into public.assets (household_id, type, name)
  values ((select actual::uuid from rls_test where step = 1), 'other', 'Sneaky');
  insert into rls_test values (6, 'B cannot add to A''s household', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (6, 'B cannot add to A''s household', 'blocked', 'blocked');
end $$;

-- B tries to change and delete A's asset (should affect 0 rows).
with changed as (update public.assets set notes = 'hacked' returning 1)
insert into rls_test select 7, 'B cannot edit A''s asset', '0', count(*)::text from changed;

with removed as (delete from public.assets returning 1)
insert into rls_test select 8, 'B cannot delete A''s asset', '0', count(*)::text from removed;

-- ---------- Signed-out visitor ----------
reset role;
insert into rls_test select 9, 'Signed-out visitor can read assets', 'false',
  has_table_privilege('anon', 'public.assets', 'select')::text;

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
