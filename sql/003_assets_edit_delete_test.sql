-- ==========================================================
-- Security test for 003_assets_edit_delete.sql
-- Run in Supabase SQL Editor AFTER 003_assets_edit_delete.sql.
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

-- ---------- B gets a household (so we know its id) ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 1, 'B household id', 'any', public.ensure_household()::text;

-- ---------- A adds two assets ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, name) values ('other', 'Lawn mower'), ('other', 'Snowblower');

-- ---------- B tries to edit and delete A's assets ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';

with changed as (update public.assets set notes = 'hacked' returning 1)
insert into rls_test select 2, 'B cannot edit A''s assets', '0', count(*)::text from changed;

with removed as (delete from public.assets returning 1)
insert into rls_test select 3, 'B cannot delete A''s assets', '0', count(*)::text from removed;

-- ---------- A edits and deletes own assets ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

with changed as (update public.assets set notes = 'Gas, 21 inch' where name = 'Lawn mower' returning 1)
insert into rls_test select 4, 'A can edit own asset', '1', count(*)::text from changed;

insert into rls_test select 5, 'B''s attempt left notes untouched', 'Gas, 21 inch',
  notes from public.assets where name = 'Lawn mower';

-- A tries to move an asset into B's household.
do $$
begin
  update public.assets
  set household_id = (select actual::uuid from rls_test where step = 1)
  where name = 'Lawn mower';
  insert into rls_test values (6, 'A cannot move asset to another household', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (6, 'A cannot move asset to another household', 'blocked', 'blocked');
end $$;

with removed as (delete from public.assets where name = 'Snowblower' returning 1)
insert into rls_test select 7, 'A can delete own asset', '1', count(*)::text from removed;

insert into rls_test select 8, 'A has 1 asset left', '1', count(*)::text from public.assets;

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
order by step;
