-- ==========================================================
-- Security test for 018_more_thing_types.sql
-- Run in Supabase SQL Editor AFTER 018_more_thing_types.sql.
--
-- Pretend users: A and B, each with their own household.
-- It checks that hobbies, pets and electronics save with their
-- details and need a name, that a hobby's expenses work but can't
-- have mileage, that unknown types and silly values are refused,
-- and that B can't see or change A's things. Then it cleans up.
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

set role authenticated;

-- ---------- A adds a hobby and an expense ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();
insert into public.assets (type, name, notes) values ('hobby', 'Cycling', 'Road bike');
insert into rls_test select 1, 'A can add a hobby', 'Cycling', name from public.assets where type = 'hobby';

insert into public.maintenance_records (asset_id, done_on, description, cost, shop)
select id, '2026-12-01', 'New tires', 120.50, 'Bike shop' from public.assets where type = 'hobby';
insert into rls_test select 2, 'A can add an expense to the hobby', '120.50', cost::text from public.maintenance_records;

do $$ begin
  insert into public.assets (type) values ('hobby');
  insert into rls_test values (3, 'A hobby needs a name', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (3, 'A hobby needs a name', 'blocked', 'blocked');
end $$;

do $$ begin
  insert into public.maintenance_records (asset_id, done_on, description, mileage_km)
  select id, '2026-12-02', 'Ride', 40 from public.assets where type = 'hobby';
  insert into rls_test values (4, 'A hobby expense can''t have mileage', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (4, 'A hobby expense can''t have mileage', 'blocked', 'blocked');
end $$;

do $$ begin
  insert into public.assets (type, name) values ('boat', 'Canoe');
  insert into rls_test values (5, 'Unknown types are still refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (5, 'Unknown types are still refused', 'blocked', 'blocked');
end $$;

-- ---------- Pets and electronics ----------
insert into public.assets (type, name, species, born_on) values ('pet', 'Biscuit', 'Dog · Labrador', '2021-04-02');
insert into rls_test select 10, 'A can add a pet with kind and birth date', 'Dog · Labrador 2021-04-02',
  species || ' ' || born_on from public.assets where type = 'pet';

insert into public.assets (type, name, brand, model, serial_number, warranty_until)
values ('electronics', 'Laptop', 'Apple', 'MacBook Air', 'C02XYZ123', '2027-06-30');
insert into rls_test select 11, 'A can add electronics with serial and warranty', 'C02XYZ123 2027-06-30',
  serial_number || ' ' || warranty_until from public.assets where type = 'electronics';

do $$ begin
  insert into public.assets (type, species) values ('pet', 'Cat');
  insert into rls_test values (12, 'A pet needs a name', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (12, 'A pet needs a name', 'blocked', 'blocked');
end $$;

do $$ begin
  insert into public.assets (type, name, serial_number) values ('electronics', 'TV', repeat('x', 101));
  insert into rls_test values (13, 'A serial number over 100 characters is refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (13, 'A serial number over 100 characters is refused', 'blocked', 'blocked');
end $$;

do $$ begin
  insert into public.assets (type, name, born_on) values ('pet', 'Old cat', '1900-01-01');
  insert into rls_test values (14, 'A birth date before 1950 is refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (14, 'A birth date before 1950 is refused', 'blocked', 'blocked');
end $$;

-- ---------- B, another household ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 6, 'B can''t see A''s hobby, pet or electronics', '0', count(*)::text from public.assets;
insert into rls_test select 7, 'B can''t see A''s hobby expense', '0', count(*)::text from public.maintenance_records;

do $$ begin
  update public.assets set name = 'Hacked', serial_number = 'Hacked' where true;
exception when others then null;
end $$;
do $$ begin
  delete from public.assets where true;
exception when others then null;
end $$;

reset role;
insert into rls_test select 8, 'B couldn''t rename or delete A''s hobby', 'Cycling', name
  from public.assets where type = 'hobby'
  and household_id = (select household_id from public.household_members
                      where user_id = 'aaaaaaaa-0000-0000-0000-000000000001');
insert into rls_test select 9, 'B couldn''t change or delete A''s pet or electronics', 'Biscuit C02XYZ123',
  (select name from public.assets where type = 'pet'
   and created_by = 'aaaaaaaa-0000-0000-0000-000000000001') || ' ' ||
  (select serial_number from public.assets where type = 'electronics'
   and created_by = 'aaaaaaaa-0000-0000-0000-000000000001');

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
where step < 90
order by step;
