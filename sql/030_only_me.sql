-- ==========================================================
-- 030: "Only me" things
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- A thing can be hidden from the rest of the household. Its records,
-- line items, reminders and receipts are hidden with it.
--
-- How it works:
--   * assets.private_to holds the one person who can see the thing.
--     Empty means the whole household can, as before.
--   * "Restrictive" rules are added on top of the household rules:
--     both must say yes.
--   * Records and reminders check that you can see their thing, and
--     line items that you can see their record, so one setting on the
--     thing covers everything under it.
--   * Only the person who added a thing can hide it.
--   * Leaving a household (or being removed) takes your hidden things
--     with you. Deleting your account deletes them.
-- ==========================================================

begin;

-- ---------- The setting ----------
-- "on delete cascade": if the person's account goes, so does the thing.
-- (Emptying the column instead would show it to the whole household.)
alter table public.assets
  add column private_to uuid references auth.users (id) on delete cascade;


-- ---------- Only the person who added a thing can hide it ----------
create function public.check_asset_privacy()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- Always the person really adding it, whatever the app sends.
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
    return new;
  end if;

  -- Who added it can't be changed to someone else. (Emptying it is
  -- allowed: that's what happens when their account is deleted.)
  if new.created_by is not null and new.created_by is distinct from old.created_by then
    new.created_by := old.created_by;
  end if;

  if new.private_to is not null
     and new.private_to is distinct from old.private_to
     and old.created_by is distinct from auth.uid() then
    raise exception 'Only the person who added this can hide it.';
  end if;

  return new;
end;
$$;

create trigger assets_check_privacy
  before insert or update on public.assets
  for each row execute function public.check_asset_privacy();


-- ---------- Things ----------
create policy "Only me things are only for that person"
  on public.assets as restrictive for all
  to authenticated
  using (private_to is null or private_to = (select auth.uid()))
  with check (private_to is null or private_to = (select auth.uid()));

-- ---------- Records and reminders: you must be able to see their thing ----------
-- The lookup in assets follows the rules above, so a hidden thing isn't found.
create policy "You must be able to see the thing"
  on public.maintenance_records as restrictive for all
  to authenticated
  using (exists (select 1 from public.assets a where a.id = asset_id))
  with check (exists (select 1 from public.assets a where a.id = asset_id));

create policy "You must be able to see the thing"
  on public.reminders as restrictive for all
  to authenticated
  using (exists (select 1 from public.assets a where a.id = asset_id))
  with check (exists (select 1 from public.assets a where a.id = asset_id));

-- ---------- Line items: you must be able to see their record ----------
create policy "You must be able to see the record"
  on public.record_line_items as restrictive for all
  to authenticated
  using (exists (select 1 from public.maintenance_records r where r.id = record_id))
  with check (exists (select 1 from public.maintenance_records r where r.id = record_id));


-- ---------- Receipts ----------
-- What the signed-in person may do with a receipt file:
--   'mine'   a record they can see uses it
--   'hidden' only records they can't see use it
--   'free'   no record uses it (just uploaded, or its record was deleted)
-- It runs with full access, because it must notice records that are
-- hidden from the person asking. It only ever gives back one word.
create function public.receipt_access(path text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when count(*) = 0 then 'free'
    when bool_or(
      a.household_id = public.my_household_id()
      and (a.private_to is null or a.private_to = auth.uid())
    ) then 'mine'
    else 'hidden'
  end
  from public.maintenance_records r
  join public.assets a on a.id = r.asset_id
  where r.receipt_path = path;
$$;

revoke execute on function public.receipt_access(text) from public, anon;
grant execute on function public.receipt_access(text) to authenticated;

-- Records can't point at a receipt that's hidden from you: that would
-- let you open it. 'mine' also lets you edit a record you took with you
-- when you left a household (its file stays in the old folder).
drop policy "Receipts must be in your household's folder (add)" on public.maintenance_records;
drop policy "Receipts must be in your household's folder (edit)" on public.maintenance_records;

create policy "Receipts must be in your household's folder (add)"
  on public.maintenance_records as restrictive for insert
  to authenticated
  with check (
    receipt_path is null
    or case public.receipt_access(receipt_path)
         when 'mine' then true
         when 'free' then split_part(receipt_path, '/', 1) in (select public.my_receipt_folders())
         else false
       end
  );

create policy "Receipts must be in your household's folder (edit)"
  on public.maintenance_records as restrictive for update
  to authenticated
  using (true)
  with check (
    receipt_path is null
    or case public.receipt_access(receipt_path)
         when 'mine' then true
         when 'free' then split_part(receipt_path, '/', 1) in (select public.my_receipt_folders())
         else false
       end
  );

-- The files themselves. 'free' files: your household's folders, or one you
-- uploaded yourself (so you can still tidy up after leaving a household).
drop policy "Members can view their household's receipts" on storage.objects;
drop policy "Members can delete their household's unattached receipts" on storage.objects;

create policy "Members can view their household's receipts"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'receipts'
    and case public.receipt_access(name)
          when 'mine' then true
          when 'free' then (storage.foldername(name))[1] in (select public.my_receipt_folders())
                        or owner_id = (select auth.uid())::text
          else false
        end
  );

create policy "Members can delete their household's unattached receipts"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'receipts'
    and public.receipt_access(name) = 'free'
    and (
      (storage.foldername(name))[1] in (select public.my_receipt_folders())
      or owner_id = (select auth.uid())::text
    )
  );


-- ---------- Leaving: your hidden things go with you ----------
-- Gives a person who has just left a new space of their own, holding their
-- hidden things. Does nothing if they have none (they get a new space the
-- next time they open the app, as before).
-- Only the functions below may call it, never the app.
create function public.take_private_things(member_id uuid, old_household_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_things uuid[];
  v_new_household_id uuid;
begin
  select array_agg(id) into v_things
  from public.assets
  where household_id = old_household_id and private_to = member_id;

  if v_things is null then
    return;
  end if;

  insert into public.households (name, created_by)
  values ('My household', member_id)
  returning id into v_new_household_id;

  insert into public.household_members (household_id, user_id, role)
  values (v_new_household_id, member_id, 'admin');

  update public.record_line_items set household_id = v_new_household_id
  where record_id in (select id from public.maintenance_records where asset_id = any (v_things));
  update public.maintenance_records set household_id = v_new_household_id where asset_id = any (v_things);
  update public.reminders           set household_id = v_new_household_id where asset_id = any (v_things);
  update public.assets              set household_id = v_new_household_id where id = any (v_things);
end;
$$;

revoke all on function public.take_private_things(uuid, uuid) from public, anon, authenticated;

-- Same as before (sql/013), plus the take_private_things line.
create or replace function public.leave_household()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household_id uuid := public.my_household_id();
begin
  if v_household_id is null then
    raise exception 'You are not in a household.';
  end if;

  perform 1 from public.households where id = v_household_id for update;

  -- Leaving alone would orphan the household and all its records.
  if not exists (
    select 1 from public.household_members
    where household_id = v_household_id and user_id <> auth.uid()
  ) then
    raise exception 'You''re the only member, so there''s no one to leave the household to.';
  end if;

  -- The last admin must hand over first.
  if public.i_am_admin() and not exists (
    select 1 from public.household_members
    where household_id = v_household_id and user_id <> auth.uid() and role = 'admin'
  ) then
    raise exception 'You''re the only admin. Make someone else admin before you leave.';
  end if;

  delete from public.household_members where user_id = auth.uid();
  perform public.take_private_things(auth.uid(), v_household_id);

  -- Your unused invite codes would still let people in, so cancel them.
  delete from public.household_invites
  where household_id = v_household_id and created_by = auth.uid() and used_at is null;
end;
$$;

-- Same as before (sql/013), plus the take_private_things line.
create or replace function public.remove_member(member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household_id uuid := public.my_household_id();
begin
  -- Lock the household so two admins can't change it at once.
  perform 1 from public.households where id = v_household_id for update;

  if not public.i_am_admin() then
    raise exception 'Only an admin can remove people.';
  end if;

  if member_id = auth.uid() then
    raise exception 'To remove yourself, use Leave household.';
  end if;

  delete from public.household_members
  where user_id = member_id and household_id = v_household_id;

  if not found then
    raise exception 'That person isn''t in your household.';
  end if;

  perform public.take_private_things(member_id, v_household_id);

  -- Their unused invite codes would still let people in, so cancel them.
  delete from public.household_invites
  where household_id = v_household_id and created_by = member_id and used_at is null;
end;
$$;


-- ---------- Deleting your account ----------
-- Same as before (sql/024), plus: when you share a household, your hidden
-- things are deleted with you. The app deletes them and their receipt files
-- first; this refuses if it hasn't, so no file is left behind.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_household_id uuid := public.my_household_id();
  v_alone boolean;
begin
  if v_user_id is null then
    raise exception 'You need to be signed in.';
  end if;

  if v_household_id is not null then
    perform 1 from public.households where id = v_household_id for update;

    v_alone := not exists (
      select 1 from public.household_members
      where household_id = v_household_id and user_id <> v_user_id
    );

    if v_alone then
      -- The receipt files must be deleted first (by the app).
      if exists (
        select 1 from public.maintenance_records
        where household_id = v_household_id and receipt_path is not null
      ) then
        raise exception 'Your receipts need to be deleted first. Try again.';
      end if;
      delete from public.households where id = v_household_id;
    else
      -- The last admin must hand over first, as when leaving.
      if public.i_am_admin() and not exists (
        select 1 from public.household_members
        where household_id = v_household_id and user_id <> v_user_id and role = 'admin'
      ) then
        raise exception 'You''re the only admin. Make someone else admin before you delete your account.';
      end if;
      if exists (
        select 1 from public.maintenance_records r
        join public.assets a on a.id = r.asset_id
        where a.private_to = v_user_id and r.receipt_path is not null
      ) then
        raise exception 'Your receipts need to be deleted first. Try again.';
      end if;
      -- Your unused invite codes would still let people in.
      delete from public.household_invites
      where household_id = v_household_id and created_by = v_user_id and used_at is null;
    end if;
  end if;

  -- Any hidden things left go too (private_to is "on delete cascade").
  delete from auth.users where id = v_user_id;
end;
$$;

commit;

-- Tell the app's data API about the new column.
notify pgrst, 'reload schema';
