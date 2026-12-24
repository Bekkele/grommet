-- ==========================================================
-- Security test for 029_small_business.sql
-- Run in Supabase SQL Editor AFTER 029_small_business.sql.
--
-- Pretend users: A and B, each with their own household.
-- It checks that a business saves with a GST number and year-end,
-- needs a name, takes expenses but not mileage, that bad values are
-- refused, and that B can't see or change A's business or its
-- expenses. Then it cleans up.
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

-- ---------- A adds a business and an expense ----------
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select public.ensure_household();

insert into public.assets (type, name, gst_number, year_end_month)
  values ('business', 'Test Studio', '12345 6789 RT0001', 12);
insert into rls_test select 1, 'A can add a business with a GST number and year-end', 'Test Studio 12345 6789 RT0001 12',
  name || ' ' || gst_number || ' ' || year_end_month from public.assets where type = 'business';

insert into public.maintenance_records (asset_id, done_on, description, cost, shop)
select id, '2026-12-01', 'Website hosting', 120.00, 'Web host' from public.assets where type = 'business';
insert into rls_test select 2, 'A can add an expense to it', '120.00', cost::text from public.maintenance_records;

do $$ begin
  insert into public.assets (type, gst_number) values ('business', '123');
  insert into rls_test values (3, 'A business needs a name', 'blocked', 'allowed');
exception when check_violation then
  insert into rls_test values (3, 'A business needs a name', 'blocked', 'blocked');
end $$;

do $$ begin
  insert into public.maintenance_records (asset_id, done_on, description, mileage_km)
  select id, '2026-12-02', 'Trip', 40 from public.assets where type = 'business';
  insert into rls_test values (4, 'A business expense can''t have mileage', 'blocked', 'allowed');
exception when others then
  insert into rls_test values (4, 'A business expense can''t have mileage', 'blocked', 'blocked');
end $$;

do $$ begin
  insert into public.assets (type, name, year_end_month) values ('business', 'Bad month', 13);
  insert into rls_test values (5, 'Month 13 is refused', 'blocked', 'allowed');
exception when check_violation then
  insert into rls_test values (5, 'Month 13 is refused', 'blocked', 'blocked');
end $$;

do $$ begin
  insert into public.assets (type, name, gst_number) values ('business', 'Long number', repeat('1', 31));
  insert into rls_test values (6, 'A GST number over 30 characters is refused', 'blocked', 'allowed');
exception when check_violation then
  insert into rls_test values (6, 'A GST number over 30 characters is refused', 'blocked', 'blocked');
end $$;

do $$ begin
  insert into public.assets (type, name) values ('boat', 'Canoe');
  insert into rls_test values (7, 'Unknown types are still refused', 'blocked', 'allowed');
exception when check_violation then
  insert into rls_test values (7, 'Unknown types are still refused', 'blocked', 'blocked');
end $$;

insert into public.assets (type, name) values ('medical', 'Grandma'), ('hobby', 'Cycling');
insert into rls_test select 8, 'Earlier types still work', '2', count(*)::text
  from public.assets where type in ('medical', 'hobby');

-- ---------- B, another household ----------
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select public.ensure_household();
insert into rls_test select 9, 'B can''t see A''s business', '0', count(*)::text from public.assets;
insert into rls_test select 10, 'B can''t see A''s business expense', '0', count(*)::text from public.maintenance_records;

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
insert into rls_test select 11, 'B couldn''t rename or delete A''s business', 'Test Studio',
  (select name from public.assets where type = 'business'
   and created_by = 'aaaaaaaa-0000-0000-0000-000000000001');
insert into rls_test select 12, 'B couldn''t delete A''s business expense', '1',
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
