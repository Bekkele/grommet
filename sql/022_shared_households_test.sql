-- ==========================================================
-- Security test for 022_shared_households.sql
-- Run in Supabase SQL Editor AFTER 022_shared_households.sql.
--
-- Pretend users:
--   A sets up a household by naming it and invites B.
--   B has a thing, a record with a receipt, a line item and a
--     reminder, then joins A: everything should come along.
--   C is in another household and must see none of it.
--   D never names their space; C joins it, so it becomes set up.
-- Then it cleans up. "pass" should be true on every row.
-- ==========================================================

-- ---------- Clean up any leftovers ----------
reset role;
delete from public.households where created_by in (
  'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003', 'dddddddd-0000-0000-0000-000000000004'
);
delete from auth.users where id in (
  'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003', 'dddddddd-0000-0000-0000-000000000004'
);

drop table if exists rls_test;
create temp table rls_test (step int, check_name text, expected text, actual text);
grant all on rls_test to authenticated;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'test-a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'test-b@example.com'),
  ('cccccccc-0000-0000-0000-000000000003', 'test-c@example.com'),
  ('dddddddd-0000-0000-0000-000000000004', 'test-d@example.com');

set role authenticated;

-- ---------- A: a new person isn't in a household yet; naming it sets it up ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 1, 'A new space is not set up', 'not set up',
  case when set_up_at is null then 'not set up' else 'set up' end from public.households;
select public.rename_household('Test household');
insert into rls_test select 2, 'Naming it sets it up', 'set up',
  case when set_up_at is null then 'not set up' else 'set up' end from public.households;
insert into rls_test select 90, 'invite code', 'any', public.create_invite();

-- ---------- B: has things, then joins A ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 91, 'B''s old household id', 'any', public.my_household_id()::text;
insert into public.assets (type, name) values ('other', 'Bike');
insert into public.maintenance_records (asset_id, done_on, description, cost, receipt_path)
select id, '2026-12-01', 'Tune-up', 80, public.my_household_id() || '/receipt.jpg' from public.assets;
insert into public.record_line_items (record_id, description, cost)
select id, 'Chain', 30 from public.maintenance_records;
insert into public.reminders (asset_id, title, every_months, next_due_on)
select id, 'Oil the chain', 3, '2027-03-01' from public.assets;

select public.join_household((select actual from rls_test where step = 90));

insert into rls_test select 4, 'B can still edit the record with its old receipt', 'Tune-up and wash',
  (select 'x');
update public.maintenance_records set description = 'Tune-up and wash' where description = 'Tune-up';
update rls_test set actual = (select description from public.maintenance_records where cost = 80) where step = 4;

-- ---------- A sees what B brought ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 5, 'A sees B''s thing', 'Bike', (select name from public.assets);
insert into rls_test select 6, 'A sees B''s record', '1', (select count(*)::text from public.maintenance_records);
insert into rls_test select 7, 'A sees B''s line item', 'Chain', (select description from public.record_line_items);
insert into rls_test select 8, 'A sees B''s reminder', 'Oil the chain', (select title from public.reminders);
insert into rls_test select 9, 'B''s old receipt folder is now A''s', 'true',
  ((select actual from rls_test where step = 91) in (select public.my_receipt_folders()))::text;

-- ---------- C, another household ----------
set request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 10, 'C can''t see the moved thing', '0', (select count(*)::text from public.assets);
insert into rls_test select 11, 'C can''t use B''s old receipt folder', 'false',
  ((select actual from rls_test where step = 91) in (select public.my_receipt_folders()))::text;
insert into public.assets (type, name) values ('other', 'Lamp');
do $$ begin
  insert into public.maintenance_records (asset_id, done_on, description, receipt_path)
  select id, '2026-12-02', 'Bulb',
         (select actual from rls_test where step = 91) || '/receipt.jpg'
  from public.assets;
  insert into rls_test values (12, 'C can''t point a record at B''s old receipt', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (12, 'C can''t point a record at B''s old receipt', 'blocked', 'blocked');
end $$;

-- ---------- D never names their space; C joins it ----------
set request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 92, 'D invite code', 'any', public.create_invite();
set request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select public.join_household((select actual from rls_test where step = 92));
set request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
insert into rls_test select 13, 'Someone joining sets the household up', 'set up',
  case when set_up_at is null then 'not set up' else 'set up' end from public.households;
insert into rls_test select 14, 'C''s lamp came along to D''s household', 'Lamp', (select name from public.assets);

-- ---------- Checked as the database owner (can see every household) ----------
reset role;
insert into rls_test select 3, 'B''s old household is gone', '0',
  (select count(*)::text from public.households where id::text = (select actual from rls_test where step = 91));

-- ---------- Clean up ----------
reset role;
reset request.jwt.claims;
delete from public.households where created_by in (
  'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003', 'dddddddd-0000-0000-0000-000000000004'
);
delete from auth.users where id in (
  'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002',
  'cccccccc-0000-0000-0000-000000000003', 'dddddddd-0000-0000-0000-000000000004'
);

-- ---------- Results ----------
select step, check_name, expected, actual,
       (expected = 'any' or expected = actual) as pass
from rls_test
where step < 90
order by step;
