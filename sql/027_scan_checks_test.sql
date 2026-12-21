-- ==========================================================
-- Security test for 027_scan_checks.sql
-- Run in Supabase SQL Editor AFTER 027_scan_checks.sql.
--
-- Pretend users: A (a Grommet admin) and B (an ordinary person),
-- in separate households. It checks that people can add rows only
-- for themselves, can't read or change them, and that only admins
-- see the totals. Then it cleans up.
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

-- ---------- B saves one scan and cancels another ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
insert into public.scan_checks (model, outcome, date_kept, title_kept, total_kept, shop_kept,
                                items_read, items_kept, items_added)
values ('test-model', 'saved', true, false, true, true, 4, 3, 1);
insert into public.scan_checks (model, outcome) values ('test-model', 'cancelled');

insert into rls_test select 1, 'B can''t read the rows, even their own', '0',
  (select count(*)::text from public.scan_checks);

do $$ begin
  insert into public.scan_checks (household_id, model, outcome)
  values ((select id from public.households where created_by = 'aaaaaaaa-0000-0000-0000-000000000001'),
          'test-model', 'saved');
  insert into rls_test values (2, 'B can''t add rows to another household', 'refused', 'saved');
exception when others then
  insert into rls_test values (2, 'B can''t add rows to another household', 'refused', 'refused');
end $$;

do $$ begin
  insert into public.scan_checks (user_id, model, outcome)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'test-model', 'saved');
  insert into rls_test values (3, 'B can''t add rows as someone else', 'refused', 'saved');
exception when others then
  insert into rls_test values (3, 'B can''t add rows as someone else', 'refused', 'refused');
end $$;

do $$ begin
  insert into public.scan_checks (model, outcome, items_read, items_kept) values ('test-model', 'saved', 1, 2);
  insert into rls_test values (4, 'More items kept than read is refused', 'refused', 'saved');
exception when check_violation then
  insert into rls_test values (4, 'More items kept than read is refused', 'refused', 'refused');
end $$;

do $$ begin
  perform * from public.admin_scan_accuracy();
  insert into rls_test values (5, 'B can''t see the totals', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (5, 'B can''t see the totals', 'blocked', 'blocked');
end $$;

-- ---------- A, the admin ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 6, 'A can''t read single rows either', '0',
  (select count(*)::text from public.scan_checks);
insert into rls_test select 7, 'A sees the totals: scans, saved, title kept, items', '2 · 1 · 0 · 4/3/1',
  scans || ' · ' || saved || ' · ' || title_kept || ' · ' || items_read || '/' || items_kept || '/' || items_added
  from public.admin_scan_accuracy() where model = 'test-model';

-- ---------- Signed-out visitors ----------
reset role;
insert into rls_test select 8, 'Signed-out visitors can''t add rows', 'false',
  has_table_privilege('anon', 'public.scan_checks', 'insert')::text;
insert into rls_test select 9, 'Signed-out visitors can''t see the totals', 'false',
  has_function_privilege('anon', 'public.admin_scan_accuracy()', 'execute')::text;

-- ---------- Clean up ----------
reset request.jwt.claims;
delete from public.scan_checks where model = 'test-model';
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
