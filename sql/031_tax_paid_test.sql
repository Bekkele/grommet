-- ==========================================================
-- Security test for 031_tax_paid.sql
-- Run in Supabase SQL Editor AFTER 031_tax_paid.sql.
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

-- ---------- A: a business and an expense with tax ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, name) values ('business', 'Test Studio');
insert into public.maintenance_records (asset_id, done_on, description, cost, gst_paid, qst_paid)
select id, '2026-11-02', 'Printer ink', 114.98, 5.00, 9.98 from public.assets;

insert into rls_test select 1, 'A sees the tax paid', '5.00 9.98',
  (select gst_paid || ' ' || qst_paid from public.maintenance_records);

update public.maintenance_records set gst_paid = 4.50, qst_paid = null;
insert into rls_test select 2, 'A can change it, or leave one empty', '4.50 none',
  (select gst_paid || ' ' || coalesce(qst_paid::text, 'none') from public.maintenance_records);

do $$ begin
  update public.maintenance_records set gst_paid = -1;
  insert into rls_test values (3, 'Negative GST/HST is refused', 'refused', 'saved');
exception when check_violation then
  insert into rls_test values (3, 'Negative GST/HST is refused', 'refused', 'refused');
end $$;

do $$ begin
  update public.maintenance_records set qst_paid = -1;
  insert into rls_test values (4, 'Negative QST is refused', 'refused', 'saved');
exception when check_violation then
  insert into rls_test values (4, 'Negative QST is refused', 'refused', 'refused');
end $$;

-- ---------- B, another household ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 5, 'B can''t see A''s expense', '0',
  (select count(*)::text from public.maintenance_records);

update public.maintenance_records set gst_paid = 99;
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 6, 'B can''t change A''s tax', '4.50',
  (select gst_paid::text from public.maintenance_records);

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
select step, check_name, expected, actual, (expected = actual) as pass
from rls_test
order by step;
