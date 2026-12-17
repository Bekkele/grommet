-- ==========================================================
-- Security test for 015_line_item_quantity.sql
-- Run in Supabase SQL Editor AFTER 015_line_item_quantity.sql.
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

-- ---------- A: a car, a record, and two line items ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, make, model, year) values ('vehicle', 'Honda', 'Civic', 2019);
insert into public.maintenance_records (asset_id, done_on, description)
select id, '2026-11-02', 'Wipers' from public.assets;
insert into public.record_line_items (record_id, description, quantity, unit_price, cost)
select id, 'Wiper blade', 2, 17.50, 35.00 from public.maintenance_records;
insert into public.record_line_items (record_id, description, cost)
select id, 'Labour', 20 from public.maintenance_records;

insert into rls_test select 1, 'A sees own quantity and unit price', '2.000 × 17.50',
  quantity::text || ' × ' || unit_price::text from public.record_line_items where description = 'Wiper blade';

insert into rls_test select 2, 'An item without them gets quantity 1, no unit price', '1',
  count(*)::text from public.record_line_items
  where description = 'Labour' and quantity = 1 and unit_price is null;

with changed as (
  update public.record_line_items set quantity = 4.5 where description = 'Labour' returning 1
)
insert into rls_test select 3, 'A can edit own quantity (decimals allowed)', '1', count(*)::text from changed;

-- Quantity 0 is refused.
do $$
begin
  update public.record_line_items set quantity = 0 where description = 'Wiper blade';
  insert into rls_test values (4, 'Quantity 0 is refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (4, 'Quantity 0 is refused', 'blocked', 'blocked');
end $$;

-- A negative unit price is refused.
do $$
begin
  update public.record_line_items set unit_price = -1 where description = 'Wiper blade';
  insert into rls_test values (5, 'Negative unit price is refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (5, 'Negative unit price is refused', 'blocked', 'blocked');
end $$;

-- ---------- B: an outsider ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();

insert into rls_test select 6, 'B cannot see A''s line items', '0',
  count(*)::text from public.record_line_items;

with changed as (update public.record_line_items set quantity = 99, unit_price = 0 returning 1)
insert into rls_test select 7, 'B cannot edit A''s quantity or unit price', '0', count(*)::text from changed;

-- ---------- Signed-out visitor ----------
reset role;
insert into rls_test select 8, 'Signed-out visitor can read line items', 'false',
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
