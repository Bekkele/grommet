-- ==========================================================
-- Security test for 020_medical_type.sql
-- Run in Supabase SQL Editor AFTER 020_medical_type.sql.
--
-- Pretend users: A and B, each with their own household.
-- It checks that a medical thing saves with a birth date, needs a
-- name, takes expenses but not mileage, that silly birth dates are
-- still refused, and that B can't see or change A's medical thing
-- or its expenses. Then it cleans up.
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

-- ---------- A adds a person and an expense ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();

insert into public.assets (type, name, born_on) values ('medical', 'Grandma', '1938-05-20');
insert into rls_test select 1, 'A can add a medical thing born before 1950', 'Grandma 1938-05-20',
  name || ' ' || born_on from public.assets where type = 'medical';

insert into public.maintenance_records (asset_id, done_on, description, cost, shop)
select id, '2026-12-01', 'New glasses', 349.99, 'Optometrist' from public.assets where type = 'medical';
insert into rls_test select 2, 'A can add an expense to it', '349.99', cost::text from public.maintenance_records;

do $$ begin
  insert into public.assets (type, born_on) values ('medical', '1990-01-01');
  insert into rls_test values (3, 'A medical thing needs a name', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (3, 'A medical thing needs a name', 'blocked', 'blocked');
end $$;

do $$ begin
  insert into public.maintenance_records (asset_id, done_on, description, mileage_km)
  select id, '2026-12-02', 'Physio', 40 from public.assets where type = 'medical';
  insert into rls_test values (4, 'A medical expense can''t have mileage', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (4, 'A medical expense can''t have mileage', 'blocked', 'blocked');
end $$;

do $$ begin
  insert into public.assets (type, name, born_on) values ('medical', 'Ghost', '1850-01-01');
  insert into rls_test values (5, 'A birth date before 1900 is refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (5, 'A birth date before 1900 is refused', 'blocked', 'blocked');
end $$;

do $$ begin
  insert into public.assets (type, name) values ('boat', 'Canoe');
  insert into rls_test values (6, 'Unknown types are still refused', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (6, 'Unknown types are still refused', 'blocked', 'blocked');
end $$;

-- ---------- B, another household ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 7, 'B can''t see A''s medical thing', '0', count(*)::text from public.assets;
insert into rls_test select 8, 'B can''t see A''s medical expense', '0', count(*)::text from public.maintenance_records;

do $$ begin
  update public.assets set name = 'Hacked' where true;
exception when others then null;
end $$;
do $$ begin
  delete from public.maintenance_records where true;
  delete from public.assets where true;
exception when others then null;
end $$;

reset role;
insert into rls_test select 9, 'B couldn''t rename or delete A''s medical thing', 'Grandma',
  (select name from public.assets where type = 'medical'
   and created_by = 'aaaaaaaa-0000-0000-0000-000000000001');
insert into rls_test select 10, 'B couldn''t delete A''s medical expense', '1',
  (select count(*)::text from public.maintenance_records r
   join public.assets a on a.id = r.asset_id
   where a.created_by = 'aaaaaaaa-0000-0000-0000-000000000001');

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
