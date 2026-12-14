-- ==========================================================
-- Security test for 012_reminders.sql
-- Run in Supabase SQL Editor AFTER 012_reminders.sql.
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

-- ---------- B: a bike ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, name) values ('other', 'B''s bike');
insert into rls_test select 0, 'B asset id', 'any', id::text from public.assets;

-- ---------- A: a car and a furnace, with two reminders ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, make, model, year, mileage_km) values ('vehicle', 'Honda', 'Civic', 2019, 80000);
insert into public.assets (type, name) values ('home', 'Furnace');

insert into public.reminders (asset_id, title, every_months, every_km, next_due_on, next_due_km)
select id, 'Oil change', 6, 8000, '2027-06-01', 88000 from public.assets where type = 'vehicle';
insert into public.reminders (asset_id, title, every_months, next_due_on)
select id, 'Replace furnace filter', 3, '2027-01-01' from public.assets where type = 'home';

insert into rls_test select 1, 'A sees own 2 reminders', '2', count(*)::text from public.reminders;

-- A tries to add a reminder to B's asset.
do $$
begin
  insert into public.reminders (asset_id, title, every_months, next_due_on)
  values ((select actual::uuid from rls_test where step = 0), 'Sneaky', 12, '2027-01-01');
  insert into rls_test values (2, 'A cannot add a reminder to B''s asset', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (2, 'A cannot add a reminder to B''s asset', 'blocked', 'blocked');
end $$;

-- A tries to move a reminder onto B's asset.
do $$
begin
  update public.reminders
  set asset_id = (select actual::uuid from rls_test where step = 0)
  where title = 'Replace furnace filter';
  if found then
    insert into rls_test values (3, 'A cannot move a reminder to B''s asset', 'blocked', 'allowed');
  else
    insert into rls_test values (3, 'A cannot move a reminder to B''s asset', 'blocked', 'blocked');
  end if;
exception when others then
  insert into rls_test values (3, 'A cannot move a reminder to B''s asset', 'blocked', 'blocked');
end $$;

-- A reminder that never repeats is refused.
do $$
begin
  insert into public.reminders (asset_id, title)
  select id, 'No schedule' from public.assets where type = 'home';
  insert into rls_test values (4, 'Reminder with no schedule is refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (4, 'Reminder with no schedule is refused', 'blocked', 'blocked');
end $$;

-- A km reminder on the furnace is refused.
do $$
begin
  insert into public.reminders (asset_id, title, every_km, next_due_km)
  select id, 'Km on a furnace', 5000, 5000 from public.assets where type = 'home';
  insert into rls_test values (5, 'Km reminder on a non-vehicle is refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (5, 'Km reminder on a non-vehicle is refused', 'blocked', 'blocked');
end $$;

-- A can edit own reminder.
with changed as (
  update public.reminders set next_due_on = '2027-02-01' where title = 'Replace furnace filter' returning 1
)
insert into rls_test select 6, 'A can edit own reminder', '1', count(*)::text from changed;

-- ---------- B ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 7, 'B cannot see A''s reminders', '0', count(*)::text from public.reminders;

with changed as (update public.reminders set title = 'Hacked' returning 1)
insert into rls_test select 8, 'B cannot edit A''s reminders', '0', count(*)::text from changed;

with removed as (delete from public.reminders returning 1)
insert into rls_test select 9, 'B cannot delete A''s reminders', '0', count(*)::text from removed;

-- ---------- A deletes a reminder, then the car: its reminder goes too ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
with removed as (delete from public.reminders where title = 'Replace furnace filter' returning 1)
insert into rls_test select 10, 'A can delete own reminder', '1', count(*)::text from removed;

delete from public.assets where type = 'vehicle';
insert into rls_test select 11, 'Deleting an asset deletes its reminders', '0',
  count(*)::text from public.reminders;

-- ---------- Signed-out visitor ----------
reset role;
insert into rls_test select 12, 'Signed-out visitor can read reminders', 'false',
  has_table_privilege('anon', 'public.reminders', 'select')::text;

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
