-- ==========================================================
-- Security test for 024_delete_account.sql
-- Run in Supabase SQL Editor AFTER 024_delete_account.sql.
--
-- Pretend users: A is alone; B (admin) and C (member) share a
-- household; D is an outsider with their own. It checks that deleting
-- while alone takes the household and everything in it, that a record
-- with a receipt blocks it, that a member's things stay with the
-- household, that the only admin is refused, that nobody else's data
-- is touched, and that signed-out callers can't use it.
-- "pass" should be true on every row.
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
grant all on rls_test to authenticated, anon;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'test-a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'test-b@example.com'),
  ('cccccccc-0000-0000-0000-000000000003', 'test-c@example.com'),
  ('dddddddd-0000-0000-0000-000000000004', 'test-d@example.com');

set role authenticated;

-- ---------- Set up: A alone with a thing, a record with a receipt and a reminder ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 90, 'A household', 'any', public.ensure_household()::text;
select public.set_my_name('Ay');
insert into public.assets (type, name) values ('other', 'A mower');
insert into public.maintenance_records (asset_id, done_on, description, receipt_path)
select id, '2026-11-02', 'Blade', public.my_household_id()::text || '/x.jpg'
from public.assets where name = 'A mower';
insert into public.reminders (asset_id, title, every_months, next_due_on)
select id, 'Sharpen', 12, '2027-11-02' from public.assets where name = 'A mower';

-- ---------- B makes a household, C joins; each adds a thing ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 91, 'B household', 'any', public.ensure_household()::text;
insert into rls_test select 92, 'code for C', 'any', public.create_invite();
insert into public.assets (type, name) values ('other', 'B grill');

set request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select public.ensure_household();
select public.join_household((select actual from rls_test where step = 92));
insert into public.assets (type, name) values ('other', 'C bike');
insert into public.maintenance_records (asset_id, done_on, description)
select id, '2026-11-03', 'Chain' from public.assets where name = 'C bike';
insert into rls_test select 93, 'code by C', 'any', public.create_invite();

-- ---------- D, an outsider ----------
set request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, name) values ('other', 'D kayak');

-- ---------- A: a record with a receipt blocks it ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
do $$ begin
  perform public.delete_my_account();
  insert into rls_test values (1, 'Alone with a receipt still on a record: refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (1, 'Alone with a receipt still on a record: refused', 'blocked', 'blocked');
end $$;
insert into rls_test select 2, 'Refused: A''s thing is still there', '1', count(*)::text from public.assets;

-- ---------- A deletes their things (as the app does), then the account ----------
delete from public.assets where name = 'A mower';
select public.delete_my_account();

reset role;
insert into rls_test select 3, 'A''s account is gone', '0',
  count(*)::text from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000001';
insert into rls_test select 4, 'A''s household is gone', '0',
  count(*)::text from public.households where id = (select actual::uuid from rls_test where step = 90);
insert into rls_test select 5, 'A''s name is gone', '0',
  count(*)::text from public.profiles where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
insert into rls_test select 6, 'A''s reminders are gone', '0',
  count(*)::text from public.reminders where household_id = (select actual::uuid from rls_test where step = 90);

-- ---------- B is the only admin, sharing with C: refused ----------
set role authenticated;
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
do $$ begin
  perform public.delete_my_account();
  insert into rls_test values (7, 'Only admin with a member: refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (7, 'Only admin with a member: refused', 'blocked', 'blocked');
end $$;

-- ---------- C (member) deletes their account ----------
set request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select public.delete_my_account();

reset role;
insert into rls_test select 8, 'C''s account is gone', '0',
  count(*)::text from auth.users where id = 'cccccccc-0000-0000-0000-000000000003';
insert into rls_test select 9, 'C''s unused invite code is gone', '0',
  count(*)::text from public.household_invites where code = (select actual from rls_test where step = 93);

set role authenticated;
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 10, 'B''s household still has both things', '2', count(*)::text from public.assets;
insert into rls_test select 11, 'C''s record stays, added by nobody now', 'true',
  (created_by is null)::text from public.maintenance_records where description = 'Chain';
insert into rls_test select 12, 'B is now alone in the household', '1', count(*)::text from public.list_members();

-- ---------- D was never touched ----------
set request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
insert into rls_test select 13, 'D still has their thing', '1', count(*)::text from public.assets;

-- ---------- Signed out ----------
set role anon;
set request.jwt.claims = '{"role":"anon"}';
do $$ begin
  perform public.delete_my_account();
  insert into rls_test values (14, 'Signed-out caller refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (14, 'Signed-out caller refused', 'blocked', 'blocked');
end $$;

-- ---------- Results, then clean up ----------
reset role;
reset request.jwt.claims;
create temp table rls_results as
  select step, check_name, expected, actual, (expected = actual) as pass
  from rls_test where step < 90;

delete from public.households where created_by in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003',
  'dddddddd-0000-0000-0000-000000000004'
) or id = (select actual::uuid from rls_test where step = 91);
delete from auth.users where id in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003',
  'dddddddd-0000-0000-0000-000000000004'
);

select * from rls_results order by step;
