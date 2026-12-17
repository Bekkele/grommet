-- ==========================================================
-- Security test for 014_line_item_codes.sql
-- Run in Supabase SQL Editor AFTER 014_line_item_codes.sql.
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

-- ---------- A: a car, a record, and a line item with a code ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, make, model, year) values ('vehicle', 'Honda', 'Civic', 2019);
insert into public.maintenance_records (asset_id, done_on, description)
select id, '2026-11-02', 'Oil change' from public.assets;
insert into public.record_line_items (record_id, description, item_code, cost)
select id, 'Oil filter', '15208AA21A', 12.55 from public.maintenance_records;
insert into public.record_line_items (record_id, description, cost)
select id, 'Labour', 80 from public.maintenance_records;

insert into rls_test select 1, 'A sees own item code', '15208AA21A',
  item_code from public.record_line_items where description = 'Oil filter';

insert into rls_test select 2, 'An item without a code is allowed', '1',
  count(*)::text from public.record_line_items where description = 'Labour' and item_code is null;

with changed as (
  update public.record_line_items set item_code = '15208AA21B' where description = 'Oil filter' returning 1
)
insert into rls_test select 3, 'A can edit own item code', '1', count(*)::text from changed;

-- A code over 100 characters is refused.
do $$
begin
  update public.record_line_items set item_code = repeat('X', 101) where description = 'Oil filter';
  insert into rls_test values (4, 'Code over 100 characters is refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (4, 'Code over 100 characters is refused', 'blocked', 'blocked');
end $$;

-- ---------- B: an outsider ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();

insert into rls_test select 5, 'B cannot see A''s item codes', '0',
  count(*)::text from public.record_line_items where item_code is not null;

with changed as (update public.record_line_items set item_code = 'HACKED' returning 1)
insert into rls_test select 6, 'B cannot edit A''s item codes', '0', count(*)::text from changed;

-- ---------- Signed-out visitor ----------
reset role;
insert into rls_test select 7, 'Signed-out visitor can read line items', 'false',
  has_table_privilege('anon', 'public.record_line_items', 'select')::text;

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
