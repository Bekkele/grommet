-- ==========================================================
-- Security test for 017_plans_and_app_admin.sql
-- Run in Supabase SQL Editor AFTER 017_plans_and_app_admin.sql.
--
-- Pretend users: A (a Grommet admin) and B (an ordinary user).
-- It checks that only A can list households and change plans,
-- that B can't make themselves Pro or admin, that end dates and
-- scan counts work, then cleans up. "pass" should be true on
-- every row.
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

-- A is a Grommet admin (added by hand, as you will add yourself).
insert into public.app_admins (user_id) values ('aaaaaaaa-0000-0000-0000-000000000001');

set role authenticated;

-- ---------- Both get a household ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();

set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 90, 'B household id', 'any', public.my_household_id()::text;

-- ---------- B, an ordinary user ----------
insert into rls_test select 1, 'B starts on Free', 'false', is_pro::text from public.my_plan();
insert into rls_test select 2, 'B is not a Grommet admin', 'false', public.is_app_admin()::text;

do $$ begin
  perform * from public.admin_list_households();
  insert into rls_test values (3, 'B cannot list every household', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (3, 'B cannot list every household', 'blocked', 'blocked');
end $$;

do $$ begin
  perform public.admin_set_plan(public.my_household_id(), 'pro');
  insert into rls_test values (4, 'B cannot give themselves Pro', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (4, 'B cannot give themselves Pro', 'blocked', 'blocked');
end $$;

do $$ begin
  update public.households set plan = 'pro';
exception when others then null;
end $$;
insert into rls_test select 5, 'B cannot set Pro by direct update', 'false', is_pro::text from public.my_plan();

do $$ begin
  insert into public.app_admins (user_id) values ('bbbbbbbb-0000-0000-0000-000000000002');
  insert into rls_test values (6, 'B cannot add themselves as admin', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (6, 'B cannot add themselves as admin', 'blocked', 'blocked');
end $$;

do $$ begin
  perform * from public.app_admins;
  insert into rls_test values (7, 'B cannot read the admin list', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (7, 'B cannot read the admin list', 'blocked', 'blocked');
end $$;

do $$ begin
  perform plan_note from public.households;
  insert into rls_test values (8, 'B cannot read the admin''s note', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (8, 'B cannot read the admin''s note', 'blocked', 'blocked');
end $$;

insert into rls_test select 9, 'B can still read their household name', 'My household', name from public.households;

-- Two reads of one receipt (a retry) and one of another: 2 scans.
insert into public.usage_log (function_name, model, receipt_path) values
  ('read-receipt', 'test', 'x/one.jpg'),
  ('read-receipt', 'test', 'x/one.jpg'),
  ('read-receipt', 'test', 'x/two.jpg');
insert into rls_test select 10, 'A retry counts as one scan', '2', scans_this_month::text from public.my_plan();
insert into rls_test select 11, 'Free limit is 10', '10', scan_limit::text from public.my_plan();

-- ---------- A, the Grommet admin ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 12, 'A is a Grommet admin', 'true', public.is_app_admin()::text;
insert into rls_test select 13, 'A sees B''s household and its 2 scans', '2', scans_this_month::text
  from public.admin_list_households() where household_id = (select actual from rls_test where step = 90)::uuid;
insert into rls_test select 14, 'A sees B''s email', 'test-b@example.com', member_emails
  from public.admin_list_households() where household_id = (select actual from rls_test where step = 90)::uuid;

select public.admin_set_plan((select actual from rls_test where step = 90)::uuid, 'pro',
  public.today_in_canada() + 30, '  Demo for B  ');

do $$ begin
  perform public.admin_set_plan((select actual from rls_test where step = 90)::uuid, 'pro',
    public.today_in_canada() - 1);
  insert into rls_test values (15, 'An end date in the past is refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (15, 'An end date in the past is refused', 'blocked', 'blocked');
end $$;

insert into rls_test select 16, 'A sees the trimmed note', 'Demo for B', plan_note
  from public.admin_list_households() where household_id = (select actual from rls_test where step = 90)::uuid;

-- ---------- B sees Pro ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 17, 'B is Pro for 30 days', 'true', is_pro::text from public.my_plan();
insert into rls_test select 18, 'Pro has no scan limit', 'null', coalesce(scan_limit::text, 'null') from public.my_plan();

-- ---------- The end date passes ----------
reset role;
update public.households set pro_until = public.today_in_canada() - 1
  where id = (select actual from rls_test where step = 90)::uuid;
set role authenticated;
insert into rls_test select 19, 'B is Free again after the end date', 'false', is_pro::text from public.my_plan();

-- ---------- A gives Pro with no end date, then takes it away ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.admin_set_plan((select actual from rls_test where step = 90)::uuid, 'pro', null, null);
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 20, 'Pro with no end date', 'true', is_pro::text from public.my_plan();

set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.admin_set_plan((select actual from rls_test where step = 90)::uuid, 'free');
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 21, 'Back to Free', 'false', is_pro::text from public.my_plan();

-- ---------- Signed-out visitor ----------
reset role;
insert into rls_test select 22, 'Signed-out visitor cannot list households', 'false',
  has_function_privilege('anon', 'public.admin_list_households()', 'execute')::text;
insert into rls_test select 23, 'Signed-out visitor cannot change plans', 'false',
  has_function_privilege('anon', 'public.admin_set_plan(uuid, text, date, text)', 'execute')::text;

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
where step < 90
order by step;
