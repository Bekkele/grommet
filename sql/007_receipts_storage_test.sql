-- ==========================================================
-- Security test for 007_receipts_storage.sql
-- Run in Supabase SQL Editor AFTER 007_receipts_storage.sql.
-- Uses two pretend users in separate households, then cleans up.
-- "pass" should be true on every row of the result.
--
-- Supabase doesn't let SQL delete stored files, so the pretend
-- files are added inside "undo" blocks: each block checks what it
-- needs, then undoes itself, so nothing is left in storage.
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

-- Give both pretend users a household and note the ids.
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 0, 'B household id', 'any', public.ensure_household()::text;
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 0, 'A household id', 'any', public.ensure_household()::text;

-- ---------- The checks ----------
do $$
declare
  a_folder text := (select actual from rls_test where check_name = 'A household id');
  b_folder text := (select actual from rls_test where check_name = 'B household id');
  a_upload text;
  a_sees  text;
  b_sees  text;
  b_into_a text;
  b_delete text;
begin
  -- Everything in here is undone at the end.
  begin
    -- A uploads into A's own folder.
    perform set_config('request.jwt.claims',
      '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);
    begin
      insert into storage.objects (bucket_id, name) values ('receipts', a_folder || '/test.jpg');
      a_upload := 'allowed';
    exception when others then
      a_upload := 'blocked';
    end;
    a_sees := (select count(*) from storage.objects where bucket_id = 'receipts')::text;

    -- B looks at, uploads into and deletes from A's folder.
    perform set_config('request.jwt.claims',
      '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}', true);
    b_sees := (select count(*) from storage.objects where bucket_id = 'receipts')::text;

    begin
      insert into storage.objects (bucket_id, name) values ('receipts', a_folder || '/sneaky.jpg');
      b_into_a := 'allowed';
    exception when others then
      b_into_a := 'blocked';
    end;

    begin
      with removed as (delete from storage.objects where bucket_id = 'receipts' returning 1)
      select case when count(*) = 0 then 'blocked' else 'allowed' end into b_delete from removed;
    exception when others then
      b_delete := 'blocked';
    end;

    raise exception 'undo';
  exception when others then
    if sqlerrm <> 'undo' then raise; end if;
  end;

  insert into rls_test values
    (1, 'A can upload to own household folder', 'allowed', a_upload),
    (2, 'A sees own receipt', '1', a_sees),
    (3, 'B cannot see A''s receipt', '0', b_sees),
    (4, 'B cannot upload into A''s folder', 'blocked', b_into_a),
    (5, 'B cannot delete A''s receipt', 'blocked', b_delete);
end $$;

-- ---------- Bucket settings ----------
reset role;
insert into rls_test select 6, 'Bucket is private', 'false', public::text from storage.buckets where id = 'receipts';
insert into rls_test select 7, 'Pretend files were undone', '0',
  count(*)::text from storage.objects where bucket_id = 'receipts' and name like '%/test.jpg';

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
