-- ==========================================================
-- Security test for 016_rename_household.sql
-- Run in Supabase SQL Editor AFTER 016_rename_household.sql.
--
-- Pretend users: A (admin), B (member of A's household) and
-- D (an outsider admin of their own household).
-- It checks that only A can rename A's household, that names
-- are trimmed and limited, that nobody can rename by writing to
-- the table directly, then cleans up. "pass" should be true on
-- every row.
-- ==========================================================

-- ---------- Clean up any leftovers ----------
reset role;
delete from public.households where created_by in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'dddddddd-0000-0000-0000-000000000004'
);
delete from auth.users where id in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'dddddddd-0000-0000-0000-000000000004'
);

drop table if exists rls_test;
create temp table rls_test (step int, check_name text, expected text, actual text);
grant all on rls_test to authenticated;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'test-a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'test-b@example.com'),
  ('dddddddd-0000-0000-0000-000000000004', 'test-d@example.com');

set role authenticated;

-- ---------- A creates a household and invites B ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 90, 'code for B', 'any', public.create_invite();

set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
select public.join_household((select actual from rls_test where step = 90));

-- ---------- Admin A renames ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 1, 'Admin A can rename (spaces trimmed)', 'The Smiths',
  public.rename_household('  The Smiths  ');
insert into rls_test select 2, 'A sees the new name', 'The Smiths', name from public.households;

do $$ begin
  perform public.rename_household('   ');
  insert into rls_test values (3, 'Blank name refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (3, 'Blank name refused', 'blocked', 'blocked');
end $$;

do $$ begin
  perform public.rename_household(repeat('x', 41));
  insert into rls_test values (4, '41-character name refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (4, '41-character name refused', 'blocked', 'blocked');
end $$;

-- ---------- Member B tries ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 5, 'Member B sees the new name', 'The Smiths', name from public.households;

do $$ begin
  perform public.rename_household('B was here');
  insert into rls_test values (6, 'Member B cannot rename', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (6, 'Member B cannot rename', 'blocked', 'blocked');
end $$;

-- Direct write: with no update rule it errors or changes nothing.
do $$ begin
  update public.households set name = 'B was here';
exception when others then null;
end $$;
insert into rls_test select 7, 'B cannot rename by direct update', 'The Smiths', name from public.households;

-- ---------- Outsider D renames only their own ----------
set request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
select public.ensure_household();
select public.rename_household('D''s place');

reset role;
insert into rls_test select 8, 'D renaming left A''s household alone', 'The Smiths', name
  from public.households where created_by = 'aaaaaaaa-0000-0000-0000-000000000001';
insert into rls_test select 9, 'D renamed their own household', 'D''s place', name
  from public.households where created_by = 'dddddddd-0000-0000-0000-000000000004';

-- ---------- Signed-out visitor ----------
insert into rls_test select 10, 'Signed-out visitor cannot call rename_household', 'false',
  has_function_privilege('anon', 'public.rename_household(text)', 'execute')::text;

-- ---------- Clean up ----------
reset role;
reset request.jwt.claims;
delete from public.households where created_by in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'dddddddd-0000-0000-0000-000000000004'
);
delete from auth.users where id in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'dddddddd-0000-0000-0000-000000000004'
);

-- ---------- Results ----------
select step, check_name, expected, actual,
       (expected = 'any' or expected = actual) as pass
from rls_test
where step < 90
order by step;
