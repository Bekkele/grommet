-- ==========================================================
-- Security test for 028_feedback.sql
-- Run in Supabase SQL Editor AFTER 028_feedback.sql.
--
-- Pretend users: A (a Grommet admin) and B (an ordinary person),
-- in separate households. It checks that people can send feedback
-- only as themselves, can't read or change it, and that only admins
-- can list it and mark it done. Then it cleans up.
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

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'test-a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'test-b@example.com');
insert into public.app_admins (user_id) values ('aaaaaaaa-0000-0000-0000-000000000001');

set role authenticated;

-- A gets a household first, so B has someone else's to try.
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();

-- ---------- B sends a bug report ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
insert into public.feedback (kind, message, app_version, page, screen_size, installed)
values ('bug', 'Test: the Save button did nothing', '0.14.0', '#home', '375x812', false);

insert into rls_test select 1, 'B can''t read feedback, even their own', '0',
  (select count(*)::text from public.feedback);

do $$ begin
  insert into public.feedback (household_id, kind, message)
  values ((select id from public.households where created_by = 'aaaaaaaa-0000-0000-0000-000000000001'),
          'bug', 'Test: wrong household');
  insert into rls_test values (2, 'B can''t send feedback as another household', 'refused', 'saved');
exception when others then
  insert into rls_test values (2, 'B can''t send feedback as another household', 'refused', 'refused');
end $$;

do $$ begin
  insert into public.feedback (kind, message, done_at) values ('idea', 'Test: already done', now());
  insert into rls_test values (3, 'B can''t send feedback marked done', 'refused', 'saved');
exception when others then
  insert into rls_test values (3, 'B can''t send feedback marked done', 'refused', 'refused');
end $$;

do $$ begin
  insert into public.feedback (kind, message) values ('complaint', 'Test: unknown kind');
  insert into rls_test values (4, 'Only bug, idea or other', 'refused', 'saved');
exception when check_violation then
  insert into rls_test values (4, 'Only bug, idea or other', 'refused', 'refused');
end $$;

do $$ begin
  insert into public.feedback (kind, message) values ('other', '   ');
  insert into rls_test values (5, 'An empty message is refused', 'refused', 'saved');
exception when check_violation then
  insert into rls_test values (5, 'An empty message is refused', 'refused', 'refused');
end $$;

do $$ begin
  perform * from public.admin_list_feedback();
  insert into rls_test values (6, 'B can''t list feedback', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (6, 'B can''t list feedback', 'blocked', 'blocked');
end $$;

do $$ begin
  perform public.admin_set_feedback_done(gen_random_uuid(), true);
  insert into rls_test values (7, 'B can''t mark feedback done', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (7, 'B can''t mark feedback done', 'blocked', 'blocked');
end $$;

-- ---------- A, the admin ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 8, 'A sees B''s report with who sent it', 'bug · test-b@example.com · 375x812',
  kind || ' · ' || email || ' · ' || screen_size
  from public.admin_list_feedback() where message like 'Test:%';

select public.admin_set_feedback_done(
  (select id from public.admin_list_feedback() where message like 'Test:%'), true);
insert into rls_test select 9, 'A can mark it done', 'done',
  case when done_at is not null then 'done' else 'new' end
  from public.admin_list_feedback() where message like 'Test:%';

-- ---------- Signed-out visitors ----------
reset role;
insert into rls_test select 10, 'Signed-out visitors can''t send feedback', 'false',
  has_table_privilege('anon', 'public.feedback', 'insert')::text;
insert into rls_test select 11, 'Signed-out visitors can''t list feedback', 'false',
  has_function_privilege('anon', 'public.admin_list_feedback()', 'execute')::text;

-- ---------- Clean up ----------
reset request.jwt.claims;
delete from public.feedback where message like 'Test:%';
delete from public.app_admins where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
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
