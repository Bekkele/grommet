-- ==========================================================
-- Security test for 001_households.sql
-- Run in Supabase SQL Editor AFTER 001_households.sql.
--
-- It creates three pretend users (A, B, C), acts as each one,
-- checks what they can see, then deletes them again.
-- The last result table shows each check: "pass" should be true
-- on every row.
-- ==========================================================

-- ---------- Clean up any leftovers from an earlier run ----------
reset role;
delete from public.households where created_by in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003'
);
delete from auth.users where id in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003'
);

drop table if exists rls_test;
create temp table rls_test (step int, check_name text, expected text, actual text);
grant all on rls_test to authenticated;

-- ---------- Three pretend users ----------
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'test-a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'test-b@example.com'),
  ('cccccccc-0000-0000-0000-000000000003', 'test-c@example.com');

-- From here on we act as a normal signed-in user, not an admin.
set role authenticated;

-- ---------- User A ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 1, 'A household id', 'any', public.ensure_household()::text;
insert into rls_test select 2, 'A: second sign-in keeps same household', 'true',
  (public.ensure_household()::text = (select actual from rls_test where step = 1))::text;
insert into rls_test select 3, 'A invite code', 'any', public.create_invite();

-- ---------- User B (different household) ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 4, 'B household id', 'any', public.ensure_household()::text;
insert into rls_test select 5, 'B sees only 1 household', '1', count(*)::text from public.households;
insert into rls_test select 6, 'B cannot see A''s members', '0',
  count(*)::text from public.household_members where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
insert into rls_test select 7, 'B cannot see A''s invites', '0', count(*)::text from public.household_invites;

-- B joins A's household with the code.
insert into rls_test select 8, 'B joins A''s household', (select actual from rls_test where step = 1),
  public.join_household((select actual from rls_test where step = 3))::text;
insert into rls_test select 9, 'B now sees 2 members', '2', count(*)::text from public.household_members;

-- ---------- User C (outsider) ----------
set request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
insert into rls_test select 10, 'C household id', 'any', public.ensure_household()::text;
insert into rls_test select 11, 'C sees only own household', '1', count(*)::text from public.households;
insert into rls_test select 12, 'C cannot see A or B as members', '0',
  count(*)::text from public.household_members where user_id <> 'cccccccc-0000-0000-0000-000000000003';
insert into rls_test select 13, 'C sees no invites', '0', count(*)::text from public.household_invites;

-- ---------- Signed-out visitor ----------
reset role;
-- "anon" is the signed-out role. We check its permission directly.
insert into rls_test select 14, 'Signed-out visitor can read households', 'false',
  has_table_privilege('anon', 'public.households', 'select')::text;

-- ---------- Clean up ----------
reset role;
reset request.jwt.claims;
delete from public.households where created_by in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003'
);
delete from auth.users where id in (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003'
);

-- ---------- Results ----------
select step, check_name, expected, actual,
       (expected = 'any' or expected = actual) as pass
from rls_test
order by step;
