-- ==========================================================
-- Security test for 030_only_me.sql
-- Run in Supabase SQL Editor AFTER 030_only_me.sql.
--
-- Pretend users: A (admin) and B share a household. B has a hidden
-- business and a shared car. A must see the car and nothing at all of
-- the business. Then B leaves, comes back and is removed, and B's
-- account is deleted.
--
-- Everything happens inside one step that is undone at the end, pretend
-- receipt files included. "pass" should be true on every row.
-- ==========================================================

reset role;
drop table if exists rls_test;
create temp table rls_test (step int, check_name text, expected text, actual text);
grant all on rls_test to authenticated;

do $$
declare
  a_id constant uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  b_id constant uuid := 'bbbbbbbb-0000-0000-0000-000000000002';
  as_a constant text := '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
  as_b constant text := '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
  folder text;       -- the shared household's receipt folder
  biz uuid;          -- B's hidden business
  car uuid;          -- B's car, shared
  sofa uuid;         -- A's sofa, shared
  secret_record uuid;
  n int;
  results jsonb := '[]';
begin
  begin
    -- Supabase blocks deleting files from SQL; allow it here so OUR rule is tested.
    perform set_config('storage.allow_delete_query', 'true', true);

    insert into auth.users (id, email) values (a_id, 'test-a@example.com'), (b_id, 'test-b@example.com');

    -- ---------- Set up ----------
    set local role authenticated;
    perform set_config('request.jwt.claims', as_a, true);
    perform public.ensure_household();
    folder := public.my_household_id()::text;
    insert into public.assets (type, name) values ('other', 'Sofa') returning id into sofa;
    perform set_config('test.code', public.create_invite(), true);

    perform set_config('request.jwt.claims', as_b, true);
    perform public.ensure_household();
    perform public.join_household(current_setting('test.code'));

    insert into storage.objects (bucket_id, name, owner_id) values
      ('receipts', folder || '/secret.jpg', b_id::text),
      ('receipts', folder || '/split.jpg', b_id::text),
      ('receipts', folder || '/car.jpg', b_id::text);

    insert into public.assets (type, name, private_to) values ('business', 'Secret Studio', b_id) returning id into biz;
    insert into public.assets (type, make, model, year) values ('vehicle', 'Honda', 'Civic', 2019) returning id into car;
    insert into public.maintenance_records (asset_id, done_on, description, receipt_path)
      values (biz, '2026-12-01', 'Hosting', folder || '/secret.jpg') returning id into secret_record;
    insert into public.record_line_items (record_id, description, cost) values (secret_record, 'Plan', 20);
    insert into public.reminders (asset_id, title, every_months, next_due_on) values (biz, 'File GST', 3, '2027-01-31');
    insert into public.maintenance_records (asset_id, done_on, description, receipt_path) values
      (car, '2026-12-02', 'Oil change', folder || '/car.jpg'),
      (biz, '2026-12-03', 'Ink', folder || '/split.jpg'),
      (car, '2026-12-03', 'Wipers', folder || '/split.jpg');

    -- ---------- B sees everything ----------
    results := results || jsonb_build_array(jsonb_build_array('B sees all 3 things', '3', (select count(*) from public.assets)::text));
    results := results || jsonb_build_array(jsonb_build_array('B sees all 4 records', '4', (select count(*) from public.maintenance_records)::text));
    results := results || jsonb_build_array(jsonb_build_array('B can open all 3 receipts', '3',
      (select count(*) from storage.objects where bucket_id = 'receipts' and name like folder || '/%')::text));

    -- ---------- A sees the shared things only ----------
    perform set_config('request.jwt.claims', as_a, true);
    results := results || jsonb_build_array(jsonb_build_array('A sees the car and sofa, not the business', 'other,vehicle',
      (select string_agg(type, ',' order by type) from public.assets)));
    results := results || jsonb_build_array(jsonb_build_array('A sees only the car''s records', 'Oil change,Wipers',
      (select string_agg(description, ',' order by description) from public.maintenance_records)));
    results := results || jsonb_build_array(jsonb_build_array('A sees no hidden line items', '0', (select count(*) from public.record_line_items)::text));
    results := results || jsonb_build_array(jsonb_build_array('A sees no hidden reminders', '0', (select count(*) from public.reminders)::text));
    results := results || jsonb_build_array(jsonb_build_array('A can''t open the hidden receipt, but can the shared ones', 'car.jpg,split.jpg',
      (select string_agg(split_part(name, '/', 2), ',' order by name) from storage.objects
       where bucket_id = 'receipts' and name like folder || '/%')));

    -- ---------- A tries to change or reach it ----------
    update public.assets set name = 'Hacked', private_to = null where id = biz;
    get diagnostics n = row_count;
    results := results || jsonb_build_array(jsonb_build_array('A can''t edit or un-hide it', '0', n::text));
    delete from public.assets where id = biz;
    get diagnostics n = row_count;
    results := results || jsonb_build_array(jsonb_build_array('A can''t delete it', '0', n::text));
    delete from public.maintenance_records where id = secret_record;
    get diagnostics n = row_count;
    results := results || jsonb_build_array(jsonb_build_array('A can''t delete its record', '0', n::text));

    begin
      insert into public.maintenance_records (asset_id, done_on, description) values (biz, '2026-12-04', 'Sneaky');
      results := results || jsonb_build_array(jsonb_build_array('A can''t add a record to it', 'blocked', 'allowed'));
    exception when others then
      results := results || jsonb_build_array(jsonb_build_array('A can''t add a record to it', 'blocked', 'blocked'));
    end;
    begin
      insert into public.reminders (asset_id, title, every_months, next_due_on) values (biz, 'Sneaky', 1, '2027-01-01');
      results := results || jsonb_build_array(jsonb_build_array('A can''t add a reminder to it', 'blocked', 'allowed'));
    exception when others then
      results := results || jsonb_build_array(jsonb_build_array('A can''t add a reminder to it', 'blocked', 'blocked'));
    end;
    begin
      insert into public.record_line_items (record_id, description) values (secret_record, 'Sneaky');
      results := results || jsonb_build_array(jsonb_build_array('A can''t add a line item to its record', 'blocked', 'allowed'));
    exception when others then
      results := results || jsonb_build_array(jsonb_build_array('A can''t add a line item to its record', 'blocked', 'blocked'));
    end;
    begin
      insert into public.maintenance_records (asset_id, done_on, description, receipt_path)
        values (sofa, '2026-12-04', 'Sneaky', folder || '/secret.jpg');
      results := results || jsonb_build_array(jsonb_build_array('A can''t add a record that opens the hidden receipt', 'blocked', 'allowed'));
    exception when others then
      results := results || jsonb_build_array(jsonb_build_array('A can''t add a record that opens the hidden receipt', 'blocked', 'blocked'));
    end;
    begin
      update public.maintenance_records set receipt_path = folder || '/secret.jpg' where description = 'Oil change';
      results := results || jsonb_build_array(jsonb_build_array('A can''t edit a record to open the hidden receipt', 'blocked', 'allowed'));
    exception when others then
      results := results || jsonb_build_array(jsonb_build_array('A can''t edit a record to open the hidden receipt', 'blocked', 'blocked'));
    end;
    begin
      update public.assets set private_to = a_id where id = car;
      results := results || jsonb_build_array(jsonb_build_array('A can''t hide the car B added', 'blocked', 'allowed'));
    exception when others then
      results := results || jsonb_build_array(jsonb_build_array('A can''t hide the car B added', 'blocked', 'blocked'));
    end;
    begin
      update public.assets set created_by = a_id where id = car;
      update public.assets set private_to = a_id where id = car;
      results := results || jsonb_build_array(jsonb_build_array('A can''t claim to have added the car, then hide it', 'blocked', 'allowed'));
    exception when others then
      results := results || jsonb_build_array(jsonb_build_array('A can''t claim to have added the car, then hide it', 'blocked', 'blocked'));
    end;
    begin
      insert into public.assets (type, name, private_to) values ('other', 'Trap', b_id);
      results := results || jsonb_build_array(jsonb_build_array('A can''t add a thing hidden as B''s', 'blocked', 'allowed'));
    exception when others then
      results := results || jsonb_build_array(jsonb_build_array('A can''t add a thing hidden as B''s', 'blocked', 'blocked'));
    end;
    begin
      perform public.take_private_things(b_id, folder::uuid);
      results := results || jsonb_build_array(jsonb_build_array('The move function can''t be called directly', 'blocked', 'allowed'));
    exception when others then
      results := results || jsonb_build_array(jsonb_build_array('The move function can''t be called directly', 'blocked', 'blocked'));
    end;

    -- ---------- A split receipt ----------
    -- A deletes the car's half: the file must stay for B's hidden half,
    -- and A can no longer open it.
    delete from public.maintenance_records where description = 'Wipers';
    delete from storage.objects where bucket_id = 'receipts' and name = folder || '/split.jpg';
    get diagnostics n = row_count;
    results := results || jsonb_build_array(jsonb_build_array('A can''t delete a file B''s hidden record still uses', '0', n::text));
    results := results || jsonb_build_array(jsonb_build_array('A can no longer open that file', '0',
      (select count(*) from storage.objects where bucket_id = 'receipts' and name = folder || '/split.jpg')::text));

    -- ---------- B shares it, hides it again ----------
    perform set_config('request.jwt.claims', as_b, true);
    update public.assets set private_to = null where id = biz;
    perform set_config('request.jwt.claims', as_a, true);
    results := results || jsonb_build_array(jsonb_build_array('Once shared, A sees it', '1', (select count(*) from public.assets where id = biz)::text));
    perform set_config('request.jwt.claims', as_b, true);
    update public.assets set private_to = b_id where id = biz;
    perform set_config('request.jwt.claims', as_a, true);
    results := results || jsonb_build_array(jsonb_build_array('Hidden again, A doesn''t', '0', (select count(*) from public.assets where id = biz)::text));
    perform set_config('test.code', public.create_invite(), true);

    -- ---------- B leaves: the business goes along, the car stays ----------
    perform set_config('request.jwt.claims', as_b, true);
    perform public.leave_household();
    results := results || jsonb_build_array(jsonb_build_array('After leaving, B still has the business only', 'Secret Studio',
      (select string_agg(coalesce(name, make), ',') from public.assets)));
    results := results || jsonb_build_array(jsonb_build_array('With its records, line item and reminder', '2 1 1',
      (select count(*) from public.maintenance_records) || ' ' || (select count(*) from public.record_line_items) || ' ' || (select count(*) from public.reminders)));
    results := results || jsonb_build_array(jsonb_build_array('B can open its receipts, but not the car''s', 'secret.jpg,split.jpg',
      (select string_agg(split_part(name, '/', 2), ',' order by name) from storage.objects
       where bucket_id = 'receipts' and name like folder || '/%')));
    update public.maintenance_records set notes = 'edited' where id = secret_record;
    get diagnostics n = row_count;
    results := results || jsonb_build_array(jsonb_build_array('B can still edit a record with a receipt', '1', n::text));

    perform set_config('request.jwt.claims', as_a, true);
    results := results || jsonb_build_array(jsonb_build_array('A keeps the car', '1', (select count(*) from public.assets where id = car)::text));
    results := results || jsonb_build_array(jsonb_build_array('A still can''t open the hidden receipts', 'car.jpg',
      (select string_agg(split_part(name, '/', 2), ',' order by name) from storage.objects
       where bucket_id = 'receipts' and name like folder || '/%')));

    -- ---------- B comes back (still hidden), then A removes B ----------
    perform set_config('request.jwt.claims', as_b, true);
    perform public.join_household(current_setting('test.code'));
    perform set_config('request.jwt.claims', as_a, true);
    results := results || jsonb_build_array(jsonb_build_array('B rejoins: the business is still hidden from A', '0', (select count(*) from public.assets where id = biz)::text));
    perform public.remove_member(b_id);
    perform set_config('test.code', public.create_invite(), true);
    perform set_config('request.jwt.claims', as_b, true);
    results := results || jsonb_build_array(jsonb_build_array('Removed by A, B still has the business', 'Secret Studio',
      (select string_agg(coalesce(name, make), ',') from public.assets)));

    -- ---------- B deletes their account while sharing ----------
    perform public.join_household(current_setting('test.code'));
    begin
      perform public.delete_my_account();
      results := results || jsonb_build_array(jsonb_build_array('Refused while hidden receipts are left', 'blocked', 'allowed'));
    exception when others then
      results := results || jsonb_build_array(jsonb_build_array('Refused while hidden receipts are left', 'blocked',
        case when sqlerrm like 'Your receipts need%' then 'blocked' else sqlerrm end));
    end;
    delete from public.maintenance_records where asset_id = biz;
    delete from storage.objects where bucket_id = 'receipts' and name in (folder || '/secret.jpg', folder || '/split.jpg');
    get diagnostics n = row_count;
    results := results || jsonb_build_array(jsonb_build_array('B can delete the hidden receipt files', '2', n::text));
    perform public.delete_my_account();

    reset role;
    results := results || jsonb_build_array(jsonb_build_array('The business went with the account, not to A', '0', (select count(*) from public.assets where id = biz)::text));
    results := results || jsonb_build_array(jsonb_build_array('The car stayed', '1', (select count(*) from public.assets where id = car)::text));

    raise exception 'undo';
  exception when others then
    if sqlerrm <> 'undo' then raise; end if;
  end;

  reset role;
  insert into rls_test
  select row_number() over (), v ->> 0, v ->> 1, v ->> 2
  from jsonb_array_elements(results) with ordinality as t (v, i)
  order by i;
end $$;

reset role;
insert into rls_test select 90, 'Everything pretend was undone', '0',
  ((select count(*) from auth.users where email in ('test-a@example.com', 'test-b@example.com'))
   + (select count(*) from public.assets where name = 'Secret Studio'))::text;

-- ---------- Results ----------
select step, check_name, expected, actual, expected is not distinct from actual as pass
from rls_test
order by step;
