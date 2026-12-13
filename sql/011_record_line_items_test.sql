-- ==========================================================
-- Security test for 011_record_line_items.sql
-- Run in Supabase SQL Editor AFTER 011_record_line_items.sql.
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

-- ---------- B: a bike with one record ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, name) values ('other', 'B''s bike');
insert into public.maintenance_records (asset_id, done_on, description)
select id, '2026-11-01', 'Tune-up' from public.assets;
insert into rls_test select 0, 'B record id', 'any', id::text from public.maintenance_records;

-- ---------- A: a car with one record and two line items ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, make, model, year) values ('vehicle', 'Honda', 'Civic', 2019);
insert into public.maintenance_records (asset_id, done_on, description)
select id, '2026-11-02', 'Oil change' from public.assets;

insert into public.record_line_items (record_id, description, cost, position)
select id, 'Synthetic oil change', 69.99, 0 from public.maintenance_records;
insert into public.record_line_items (record_id, description, cost, position)
select id, 'Oil filter', 9.65, 1 from public.maintenance_records;

insert into rls_test select 1, 'A sees own 2 line items', '2', count(*)::text from public.record_line_items;

-- A tries to add a line item to B's record.
do $$
begin
  insert into public.record_line_items (record_id, description)
  values ((select actual::uuid from rls_test where step = 0), 'Sneaky');
  insert into rls_test values (2, 'A cannot add a line item to B''s record', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (2, 'A cannot add a line item to B''s record', 'blocked', 'blocked');
end $$;

-- A tries to move a line item onto B's record.
do $$
begin
  update public.record_line_items
  set record_id = (select actual::uuid from rls_test where step = 0)
  where description = 'Oil filter';
  if found then
    insert into rls_test values (3, 'A cannot move a line item to B''s record', 'blocked', 'allowed');
  else
    insert into rls_test values (3, 'A cannot move a line item to B''s record', 'blocked', 'blocked');
  end if;
exception when others then
  insert into rls_test values (3, 'A cannot move a line item to B''s record', 'blocked', 'blocked');
end $$;

-- An empty description is refused.
do $$
begin
  insert into public.record_line_items (record_id, description)
  select id, '   ' from public.maintenance_records;
  insert into rls_test values (4, 'Blank line item is refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (4, 'Blank line item is refused', 'blocked', 'blocked');
end $$;

-- A can edit own line item.
with changed as (
  update public.record_line_items set cost = 10.00 where description = 'Oil filter' returning 1
)
insert into rls_test select 5, 'A can edit own line item', '1', count(*)::text from changed;

-- ---------- B ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 6, 'B cannot see A''s line items', '0', count(*)::text from public.record_line_items;

with changed as (update public.record_line_items set cost = 0 returning 1)
insert into rls_test select 7, 'B cannot edit A''s line items', '0', count(*)::text from changed;

with removed as (delete from public.record_line_items returning 1)
insert into rls_test select 8, 'B cannot delete A''s line items', '0', count(*)::text from removed;

-- ---------- A deletes the record: its line items go too ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
delete from public.maintenance_records;
insert into rls_test select 9, 'Deleting a record deletes its line items', '0',
  count(*)::text from public.record_line_items;

-- ---------- Signed-out visitor ----------
reset role;
insert into rls_test select 10, 'Signed-out visitor can read line items', 'false',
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
