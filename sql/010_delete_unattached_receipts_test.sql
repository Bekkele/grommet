-- ==========================================================
-- Security test for 010_delete_unattached_receipts.sql
-- Run in Supabase SQL Editor AFTER 010_delete_unattached_receipts.sql.
-- Uses two pretend users in separate households, then cleans up.
-- Pretend files are undone at the end (like the 007 test).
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

set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
insert into rls_test select 0, 'B household id', 'any', public.ensure_household()::text;
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into rls_test select 0, 'A household id', 'any', public.ensure_household()::text;

-- ---------- The checks ----------
do $$
declare
  a_folder text := (select actual from rls_test where check_name = 'A household id');
  b_deletes_a   text;
  a_attached    text;
  a_unattached  text;
  remaining     text;
begin
  -- Everything in here is undone at the end.
  begin
    -- Supabase normally blocks deleting storage files from SQL; allow it
    -- just for this test so we're testing OUR rule, not that block.
    perform set_config('storage.allow_delete_query', 'true', true);

    -- A uploads two receipts and attaches one of them to a record.
    perform set_config('request.jwt.claims',
      '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);
    insert into storage.objects (bucket_id, name) values
      ('receipts', a_folder || '/attached.jpg'),
      ('receipts', a_folder || '/cancelled.jpg');
    insert into public.assets (type, make, model, year) values ('vehicle', 'Honda', 'Civic', 2019);
    insert into public.maintenance_records (asset_id, done_on, description, receipt_path)
    select id, '2026-11-02', 'Oil change', a_folder || '/attached.jpg' from public.assets;

    -- B tries to delete A's unattached receipt.
    perform set_config('request.jwt.claims',
      '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}', true);
    with removed as (
      delete from storage.objects
      where bucket_id = 'receipts' and name = a_folder || '/cancelled.jpg'
      returning 1
    )
    select count(*)::text into b_deletes_a from removed;

    -- A tries to delete the attached receipt, then the unattached one.
    perform set_config('request.jwt.claims',
      '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);
    with removed as (
      delete from storage.objects
      where bucket_id = 'receipts' and name = a_folder || '/attached.jpg'
      returning 1
    )
    select count(*)::text into a_attached from removed;

    with removed as (
      delete from storage.objects
      where bucket_id = 'receipts' and name = a_folder || '/cancelled.jpg'
      returning 1
    )
    select count(*)::text into a_unattached from removed;

    remaining := (select string_agg(split_part(name, '/', 2), ',')
                  from storage.objects where bucket_id = 'receipts');

    raise exception 'undo';
  exception when others then
    if sqlerrm <> 'undo' then raise; end if;
  end;

  insert into rls_test values
    (1, 'B cannot delete A''s receipt', '0', b_deletes_a),
    (2, 'A cannot delete a receipt attached to a record', '0', a_attached),
    (3, 'A can delete own unattached receipt', '1', a_unattached),
    (4, 'Only the attached receipt is left', 'attached.jpg', remaining);
end $$;

-- ---------- Clean up ----------
reset role;
insert into rls_test select 5, 'Pretend files were undone', '0',
  count(*)::text from storage.objects
  where bucket_id = 'receipts' and name like any (array['%/attached.jpg', '%/cancelled.jpg']);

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
