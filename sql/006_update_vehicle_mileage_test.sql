-- ==========================================================
-- Test for 006_update_vehicle_mileage.sql
-- Run in Supabase SQL Editor AFTER 006_update_vehicle_mileage.sql.
-- Uses one pretend user, then cleans up.
-- "pass" should be true on every row of the result.
-- ==========================================================

-- ---------- Clean up any leftovers ----------
reset role;
delete from public.households where created_by = 'aaaaaaaa-0000-0000-0000-000000000001';
delete from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000001';

drop table if exists rls_test;
create temp table rls_test (step int, check_name text, expected text, actual text);
grant all on rls_test to authenticated;

insert into auth.users (id, email) values ('aaaaaaaa-0000-0000-0000-000000000001', 'test-a@example.com');

set role authenticated;
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();

-- A car at 84,500 km and a car with no mileage yet.
insert into public.assets (type, make, model, year, mileage_km) values ('vehicle', 'Honda', 'Civic', 2019, 84500);
insert into public.assets (type, make, model, year) values ('vehicle', 'Ford', 'F-150', 2021);

-- Higher mileage raises the car's mileage.
insert into public.maintenance_records (asset_id, done_on, description, mileage_km)
select id, '2026-12-01', 'Oil change', 86000 from public.assets where make = 'Honda';
insert into rls_test select 1, 'Higher record mileage raises car mileage', '86000',
  mileage_km::text from public.assets where make = 'Honda';

-- Lower mileage (an older receipt) leaves it alone.
insert into public.maintenance_records (asset_id, done_on, description, mileage_km)
select id, '2026-06-01', 'Tire rotation', 80000 from public.assets where make = 'Honda';
insert into rls_test select 2, 'Lower record mileage leaves car mileage alone', '86000',
  mileage_km::text from public.assets where make = 'Honda';

-- A record with no mileage leaves it alone.
insert into public.maintenance_records (asset_id, done_on, description)
select id, '2026-12-02', 'Wipers' from public.assets where make = 'Honda';
insert into rls_test select 3, 'Record without mileage leaves car mileage alone', '86000',
  mileage_km::text from public.assets where make = 'Honda';

-- Editing a record to a higher mileage raises it too.
update public.maintenance_records set mileage_km = 86500 where description = 'Oil change';
insert into rls_test select 4, 'Editing a record higher raises car mileage', '86500',
  mileage_km::text from public.assets where make = 'Honda';

-- A car with no mileage gets the record's mileage.
insert into public.maintenance_records (asset_id, done_on, description, mileage_km)
select id, '2026-12-01', 'Oil change', 42000 from public.assets where make = 'Ford';
insert into rls_test select 5, 'Car with no mileage gets record mileage', '42000',
  mileage_km::text from public.assets where make = 'Ford';

-- ---------- Clean up ----------
reset role;
reset request.jwt.claims;
delete from public.households where created_by = 'aaaaaaaa-0000-0000-0000-000000000001';
delete from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000001';

-- ---------- Results ----------
select step, check_name, expected, actual,
       (expected = 'any' or expected = actual) as pass
from rls_test
order by step;
