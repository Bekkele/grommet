-- ==========================================================
-- Security test for 019_display_names.sql
-- Run in Supabase SQL Editor AFTER 019_display_names.sql.
--
-- Pretend users: A and B share a household; D has their own.
-- It checks that you can set, trim and clear your own name, that
-- household members see each other's names and outsiders don't,
-- that nobody can write to profiles directly or change someone
-- else's name, then cleans up. "pass" should be true on every row.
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
grant all on rls_test to authenticated, anon;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'test-a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'test-b@example.com'),
  ('dddddddd-0000-0000-0000-000000000004', 'test-d@example.com');

set role authenticated;

-- ---------- A makes a household and invites B; D has their own ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 90, 'code for B', 'any', public.create_invite();

set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
select public.join_household((select actual from rls_test where step = 90));

set request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
select public.ensure_household();
select public.set_my_name('Dee');

-- ---------- A sets a name ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 1, 'A can set a name (spaces trimmed)', 'Bekkele', public.set_my_name('  Bekkele  ');
insert into rls_test select 2, 'A can change it', 'Bek', public.set_my_name('Bek');
insert into rls_test select 3, 'A sees own name in the member list', 'Bek',
  display_name from public.list_members() where is_me;

do $$ begin
  perform public.set_my_name(repeat('x', 41));
  insert into rls_test values (4, 'Name over 40 characters refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (4, 'Name over 40 characters refused', 'blocked', 'blocked');
end $$;

do $$ begin
  insert into public.profiles (user_id, display_name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Direct');
  insert into rls_test values (5, 'A can''t write to profiles directly', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (5, 'A can''t write to profiles directly', 'blocked', 'blocked');
end $$;

-- Updating or deleting directly changes nothing (no rules allow it).
update public.profiles set display_name = 'Hacked';
delete from public.profiles;
insert into rls_test select 6, 'Direct update and delete change nothing', 'Bek',
  display_name from public.list_members() where is_me;

insert into rls_test select 7, 'A reads only own row from profiles', '1', count(*)::text from public.profiles;

-- ---------- B, same household ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 8, 'B sees A''s name in the member list', 'Bek',
  display_name from public.list_members() where not is_me;
insert into rls_test select 9, 'B can''t read A''s profile row directly', '0', count(*)::text from public.profiles;

-- set_my_name only ever changes your own name.
select public.set_my_name('Bee');
insert into rls_test select 10, 'B setting a name leaves A''s alone', 'Bek',
  display_name from public.list_members() where not is_me;

-- ---------- D, another household ----------
set request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
insert into rls_test select 11, 'D sees only themself in the member list', 'Dee',
  string_agg(coalesce(display_name, '-'), ',') from public.list_members();

-- ---------- A clears the name ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 12, 'An empty name clears it', 'cleared',
  coalesce(public.set_my_name('   '), 'cleared');
insert into rls_test select 13, 'Cleared name shows as nothing', 'none',
  coalesce(display_name, 'none') from public.list_members() where is_me;

-- ---------- Signed out ----------
reset role;
set role anon;
do $$ begin
  perform public.set_my_name('Anon');
  insert into rls_test values (14, 'Signed-out visitors can''t set a name', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (14, 'Signed-out visitors can''t set a name', 'blocked', 'blocked');
end $$;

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
insert into rls_test select 15, 'Deleting the accounts deleted their names', '0',
  count(*)::text from public.profiles
  where user_id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002',
                    'dddddddd-0000-0000-0000-000000000004');

-- ---------- Results ----------
select step, check_name, expected, actual,
       (expected = 'any' or expected = actual) as pass
from rls_test
where step < 90
order by step;
