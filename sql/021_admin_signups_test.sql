-- ==========================================================
-- Security test for 021_admin_signups.sql
-- Run in Supabase SQL Editor AFTER 021_admin_signups.sql.
--
-- Pretend users: A (a Grommet admin) and B (an ordinary person).
-- It checks that A sees B's sign-up with name and household, that
-- B can't call the function, and that signed-out visitors can't
-- either. Then it cleans up.
-- "pass" should be true on every row.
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

insert into auth.users (id, email, created_at) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'test-a@example.com', now() - interval '1 minute'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'test-b@example.com', now());
insert into public.app_admins (user_id) values ('aaaaaaaa-0000-0000-0000-000000000001');

set role authenticated;

-- ---------- B signs up, sets a name, and tries to look ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
select public.set_my_name('Bee Test');

do $$ begin
  perform * from public.admin_list_signups();
  insert into rls_test values (1, 'B can''t see sign-ups', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (1, 'B can''t see sign-ups', 'blocked', 'blocked');
end $$;

-- ---------- A, the admin ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 2, 'A sees B''s sign-up with name and household', 'Bee Test · has household',
  display_name || ' · ' || case when household_name is not null then 'has household' else 'none' end
  from public.admin_list_signups() where email = 'test-b@example.com';
insert into rls_test select 3, 'Newest sign-ups come first', 'true',
  ((select signed_up_at from public.admin_list_signups() limit 1) >=
   (select max(signed_up_at) from public.admin_list_signups()))::text;

-- ---------- Signed-out visitors ----------
reset role;
insert into rls_test select 4, 'Signed-out visitors can''t call it', 'false',
  has_function_privilege('anon', 'public.admin_list_signups()', 'execute')::text;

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
