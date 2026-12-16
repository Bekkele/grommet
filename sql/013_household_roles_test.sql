-- ==========================================================
-- Security test for 013_household_roles.sql
-- Run in Supabase SQL Editor AFTER 013_household_roles.sql.
--
-- Pretend users: A (admin), B and C (members of A's household),
-- and D (an outsider with their own household).
-- It checks that only admins can remove, promote and reset, that
-- nobody can change roles by writing to the table directly, and
-- then cleans up. "pass" should be true on every row.
-- ==========================================================

-- ---------- Clean up any leftovers ----------
reset role;
delete from public.households where created_by in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003',
  'dddddddd-0000-0000-0000-000000000004'
);
delete from auth.users where id in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003',
  'dddddddd-0000-0000-0000-000000000004'
);

drop table if exists rls_test;
create temp table rls_test (step int, check_name text, expected text, actual text);
grant all on rls_test to authenticated;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'test-a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'test-b@example.com'),
  ('cccccccc-0000-0000-0000-000000000003', 'test-c@example.com'),
  ('dddddddd-0000-0000-0000-000000000004', 'test-d@example.com');

set role authenticated;

-- ---------- A creates a household, an asset and two codes ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, name) values ('other', 'A''s bike');
insert into rls_test select 1, 'Creator A is admin', 'admin', role from public.list_members() where is_me;
insert into rls_test select 90, 'code for B', 'any', public.create_invite();
insert into rls_test select 91, 'code for C', 'any', public.create_invite();

-- ---------- B and C join ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
select public.join_household((select actual from rls_test where step = 90));
insert into rls_test select 2, 'B joins as member', 'member', role from public.list_members() where is_me;
insert into rls_test select 3, 'B sees both members', '2', count(*)::text from public.list_members();

set request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select public.ensure_household();
select public.join_household((select actual from rls_test where step = 91));

-- ---------- B (a member) tries admin things ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';

do $$ begin
  perform public.remove_member('cccccccc-0000-0000-0000-000000000003');
  insert into rls_test values (4, 'Member B cannot remove C', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (4, 'Member B cannot remove C', 'blocked', 'blocked');
end $$;

do $$ begin
  perform public.make_admin('bbbbbbbb-0000-0000-0000-000000000002');
  insert into rls_test values (5, 'Member B cannot make self admin', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (5, 'Member B cannot make self admin', 'blocked', 'blocked');
end $$;

do $$ begin
  perform public.reset_invites();
  insert into rls_test values (6, 'Member B cannot reset codes', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (6, 'Member B cannot reset codes', 'blocked', 'blocked');
end $$;

-- Direct writes to the table. With no rules allowing them,
-- they either error or change nothing.
do $$ begin
  update public.household_members set role = 'admin'
  where user_id = 'bbbbbbbb-0000-0000-0000-000000000002';
exception when others then null;
end $$;
insert into rls_test select 7, 'B cannot set own role by direct update', 'member', role
  from public.list_members() where is_me;

do $$ begin
  delete from public.household_members where user_id = 'cccccccc-0000-0000-0000-000000000003';
exception when others then null;
end $$;
insert into rls_test select 8, 'B cannot remove C by direct delete', '3', count(*)::text from public.list_members();

do $$ begin
  insert into public.household_members (user_id, household_id, role)
  values ('dddddddd-0000-0000-0000-000000000004', public.my_household_id(), 'admin');
  insert into rls_test values (9, 'B cannot add D by direct insert', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (9, 'B cannot add D by direct insert', 'blocked', 'blocked');
end $$;

-- ---------- D (an outsider admin) tries to reach into A's household ----------
set request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 10, 'Outsider D sees only self', '1', count(*)::text from public.list_members();

do $$ begin
  perform public.remove_member('bbbbbbbb-0000-0000-0000-000000000002');
  insert into rls_test values (11, 'Outsider D cannot remove B', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (11, 'Outsider D cannot remove B', 'blocked', 'blocked');
end $$;

do $$ begin
  perform public.make_admin('bbbbbbbb-0000-0000-0000-000000000002');
  insert into rls_test values (12, 'Outsider D cannot make B admin', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (12, 'Outsider D cannot make B admin', 'blocked', 'blocked');
end $$;

-- ---------- A, the only admin, tries to leave ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
do $$ begin
  perform public.leave_household();
  insert into rls_test values (13, 'Last admin A cannot leave', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (13, 'Last admin A cannot leave', 'blocked', 'blocked');
end $$;

-- A hands over admin to B.
select public.make_admin('bbbbbbbb-0000-0000-0000-000000000002');
insert into rls_test select 14, 'A made B admin', 'admin', role
  from public.list_members() where user_id = 'bbbbbbbb-0000-0000-0000-000000000002';

-- A makes a code, then resets. The code must stop working.
insert into rls_test select 93, 'code before reset', 'any', public.create_invite();
insert into rls_test select 15, 'Admin A reset cancels unused codes', 'true', (public.reset_invites() >= 1)::text;

set request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
do $$ begin
  perform public.join_household((select actual from rls_test where step = 93));
  insert into rls_test values (16, 'Old code fails after reset', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (16, 'Old code fails after reset', 'blocked', 'blocked');
end $$;

-- ---------- A leaves (B is admin now) ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.leave_household();
insert into rls_test select 17, 'After leaving, A sees no assets', '0', count(*)::text from public.assets;
insert into rls_test select 18, 'After leaving, A sees no members', '0', count(*)::text from public.list_members();

-- C makes a code now, to check it dies when C is removed.
set request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
insert into rls_test select 92, 'code made by C', 'any', public.create_invite();

-- ---------- Admin B removes C ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.remove_member('cccccccc-0000-0000-0000-000000000003');
insert into rls_test select 19, 'B now alone in household', '1', count(*)::text from public.list_members();

do $$ begin
  perform public.leave_household();
  insert into rls_test values (20, 'Only member B cannot leave', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (20, 'Only member B cannot leave', 'blocked', 'blocked');
end $$;

set request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
insert into rls_test select 21, 'Removed C sees no assets', '0', count(*)::text from public.assets;

set request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
do $$ begin
  perform public.join_household((select actual from rls_test where step = 92));
  insert into rls_test values (22, 'Removed C''s code no longer works', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (22, 'Removed C''s code no longer works', 'blocked', 'blocked');
end $$;

-- Removed C gets a fresh household of their own, as admin.
set request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 23, 'C is admin of a new household', 'admin', role from public.list_members() where is_me;

-- ---------- Signed-out visitor ----------
reset role;
insert into rls_test select 24, 'Signed-out visitor cannot call list_members', 'false',
  has_function_privilege('anon', 'public.list_members()', 'execute')::text;

-- ---------- Clean up ----------
reset role;
reset request.jwt.claims;
delete from public.households where created_by in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003',
  'dddddddd-0000-0000-0000-000000000004'
);
delete from auth.users where id in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003',
  'dddddddd-0000-0000-0000-000000000004'
);

-- ---------- Results ----------
select step, check_name, expected, actual,
       (expected = 'any' or expected = actual) as pass
from rls_test
where step < 90
order by step;
