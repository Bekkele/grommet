-- ==========================================================
-- Security test for 008_usage_log.sql
-- Run in Supabase SQL Editor AFTER 008_usage_log.sql.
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

-- ---------- B gets a household ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 0, 'B household id', 'any', public.ensure_household()::text;

-- ---------- A logs a call ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();

insert into public.usage_log (function_name, model, prompt_tokens, output_tokens, total_tokens)
values ('read-receipt', 'gemini-2.5-flash', 1300, 150, 1450);

insert into rls_test select 1, 'A sees own usage row', '1', count(*)::text from public.usage_log;
insert into rls_test select 2, 'Row got A''s user id automatically', 'aaaaaaaa-0000-0000-0000-000000000001',
  user_id::text from public.usage_log;

-- A tries to log a row as if it were B.
do $$
begin
  insert into public.usage_log (user_id, function_name, model)
  values ('bbbbbbbb-0000-0000-0000-000000000002', 'read-receipt', 'x');
  insert into rls_test values (3, 'A cannot log a row as B', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (3, 'A cannot log a row as B', 'blocked', 'blocked');
end $$;

-- A tries to log a row into B's household.
do $$
begin
  insert into public.usage_log (household_id, function_name, model)
  values ((select actual::uuid from rls_test where step = 0), 'read-receipt', 'x');
  insert into rls_test values (4, 'A cannot log into B''s household', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (4, 'A cannot log into B''s household', 'blocked', 'blocked');
end $$;

-- A tries to shrink their own numbers.
with changed as (update public.usage_log set total_tokens = 0 returning 1)
insert into rls_test select 5, 'Usage rows cannot be edited', '0', count(*)::text from changed;

-- ---------- B ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 6, 'B cannot see A''s usage', '0', count(*)::text from public.usage_log;

with removed as (delete from public.usage_log returning 1)
insert into rls_test select 7, 'B cannot delete A''s usage', '0', count(*)::text from removed;

-- ---------- Signed-out visitor ----------
reset role;
insert into rls_test select 8, 'Signed-out visitor can read usage', 'false',
  has_table_privilege('anon', 'public.usage_log', 'select')::text;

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
where step > 0
order by step;
