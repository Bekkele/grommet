-- ==========================================================
-- Security test for 032_admin_last_seen.sql
-- Run in Supabase SQL Editor AFTER 032_admin_last_seen.sql.
--
-- Pretend users: A (a Grommet admin) and B (an ordinary person).
-- It checks that A sees B's sign-up, last sign-in and last seen, that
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

-- B signed in 3 days ago and their session was renewed 1 day ago.
-- A has never signed in and has done nothing.
insert into auth.users (id, email, created_at, last_sign_in_at) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'test-a@example.com', now() - interval '1 minute', null),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'test-b@example.com', now(), now() - interval '3 days');
insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at) values
  ('bbbbbbbb-1111-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002',
   now() - interval '3 days', now() - interval '1 day', (now() - interval '1 day') at time zone 'UTC');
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

insert into rls_test select 5, 'B''s last sign-in was 3 days ago', '3',
  round(extract(epoch from now() - last_sign_in_at) / 86400)::text
  from public.admin_list_signups() where email = 'test-b@example.com';
insert into rls_test select 6, 'B was last seen 1 day ago (session renewed)', '1',
  round(extract(epoch from now() - last_seen_at) / 86400)::text
  from public.admin_list_signups() where email = 'test-b@example.com';
insert into rls_test select 7, 'Someone who never signed in has no dates', 'none',
  coalesce(last_sign_in_at::text, last_seen_at::text, 'none')
  from public.admin_list_signups() where email = 'test-a@example.com';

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
