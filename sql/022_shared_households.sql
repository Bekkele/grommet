-- ==========================================================
-- 022: Households you set up on purpose, and joining with your things
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- How it works:
--   * Everyone still has a private space behind the scenes (it's what
--     keeps each person's data private), but the app only calls it a
--     household once it's set up. set_up_at is empty until then.
--   * Naming it (rename_household) sets it up. Joining someone else's
--     household also marks that household as set up.
--   * Existing households with 2+ people, or a name other than
--     "My household", count as set up already.
--   * Joining a household now brings your things along: your things,
--     records, line items and reminders move into the new household.
--     (Before, they were deleted with your old space.)
--   * Receipt files stay where they are, in the old folder. A new
--     table, receipt_folders, remembers which household an old folder
--     now belongs to, and the receipt rules accept those folders too.
--     New receipts still go in your household's own folder.
-- ==========================================================

-- ---------- Set up on purpose ----------
alter table public.households add column set_up_at timestamptz;
-- The app may read it (households only allow listed columns, see 017).
grant select (set_up_at) on public.households to authenticated;

update public.households h
set set_up_at = now()
where h.name <> 'My household'
   or (select count(*) from public.household_members m where m.household_id = h.id) > 1;


-- ---------- Old receipt folders ----------
-- folder: an old household id (the first part of a receipt's path)
-- household_id: the household those receipts belong to now
create table public.receipt_folders (
  folder       text primary key,
  household_id uuid not null references public.households (id) on delete cascade
);

-- Row-level security on, with no rules: the app can't read or change
-- it. Only the functions below use it.
alter table public.receipt_folders enable row level security;
revoke all on public.receipt_folders from anon, authenticated;

-- Every receipt folder my household may use: its own, plus old ones
-- from people who joined with their things.
create function public.my_receipt_folders()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select public.my_household_id()::text
  union
  select folder from public.receipt_folders where household_id = public.my_household_id();
$$;

revoke execute on function public.my_receipt_folders() from public, anon;
grant execute on function public.my_receipt_folders() to authenticated;


-- ---------- Records may point to receipts in those folders ----------
drop policy "Receipts must be in your household's folder (add)" on public.maintenance_records;
drop policy "Receipts must be in your household's folder (edit)" on public.maintenance_records;

create policy "Receipts must be in your household's folder (add)"
  on public.maintenance_records
  as restrictive
  for insert
  to authenticated
  with check (
    receipt_path is null
    or split_part(receipt_path, '/', 1) in (select public.my_receipt_folders())
  );

create policy "Receipts must be in your household's folder (edit)"
  on public.maintenance_records
  as restrictive
  for update
  to authenticated
  using (true)
  with check (
    receipt_path is null
    or split_part(receipt_path, '/', 1) in (select public.my_receipt_folders())
  );


-- ---------- Viewing and deleting receipt files in those folders ----------
-- (Uploading stays your household's own folder only.)
drop policy "Members can view their household's receipts" on storage.objects;
drop policy "Members can delete their household's unattached receipts" on storage.objects;

create policy "Members can view their household's receipts"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] in (select public.my_receipt_folders())
  );

create policy "Members can delete their household's unattached receipts"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] in (select public.my_receipt_folders())
    and not exists (
      select 1 from public.maintenance_records r where r.receipt_path = objects.name
    )
  );


-- ---------- Naming the household sets it up ----------
create or replace function public.rename_household(new_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(new_name, ''));
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in.';
  end if;

  if not public.i_am_admin() then
    raise exception 'Only an admin can rename the household.';
  end if;

  if char_length(v_name) < 1 then
    raise exception 'Enter a name for your household.';
  end if;

  if char_length(v_name) > 40 then
    raise exception 'Use 40 characters or fewer.';
  end if;

  update public.households
  set name = v_name,
      set_up_at = coalesce(set_up_at, now())
  where id = public.my_household_id();

  return v_name;
end;
$$;


-- ---------- Joining brings your things along ----------
create or replace function public.join_household(invite_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.household_invites;
  v_old_household_id uuid := public.my_household_id();
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in.';
  end if;

  -- "for update" locks the invite so two people can't use it at once.
  select * into v_invite
  from public.household_invites
  where code = upper(trim(invite_code))
  for update;

  if not found or v_invite.used_at is not null or v_invite.expires_at < now() then
    raise exception 'That invite code is not valid or has expired.';
  end if;

  if v_old_household_id = v_invite.household_id then
    raise exception 'You are already in this household.';
  end if;

  if v_old_household_id is not null then
    -- Don't leave other people behind in a household by accident.
    if exists (
      select 1 from public.household_members
      where household_id = v_old_household_id and user_id <> auth.uid()
    ) then
      raise exception 'You already share a household with someone else.';
    end if;

    -- Bring your things along.
    update public.assets              set household_id = v_invite.household_id where household_id = v_old_household_id;
    update public.maintenance_records set household_id = v_invite.household_id where household_id = v_old_household_id;
    update public.record_line_items   set household_id = v_invite.household_id where household_id = v_old_household_id;
    update public.reminders           set household_id = v_invite.household_id where household_id = v_old_household_id;

    -- Your receipt files stay in your old folder; remember it's theirs now.
    update public.receipt_folders set household_id = v_invite.household_id
    where household_id = v_old_household_id;
    insert into public.receipt_folders (folder, household_id)
    values (v_old_household_id::text, v_invite.household_id)
    on conflict (folder) do update set household_id = excluded.household_id;

    delete from public.household_members where user_id = auth.uid();
    delete from public.households where id = v_old_household_id;
  end if;

  insert into public.household_members (household_id, user_id)
  values (v_invite.household_id, auth.uid());

  update public.household_invites
  set used_by = auth.uid(), used_at = now()
  where code = v_invite.code;

  -- Someone joined, so it's a real household now.
  update public.households
  set set_up_at = coalesce(set_up_at, now())
  where id = v_invite.household_id;

  return v_invite.household_id;
end;
$$;

notify pgrst, 'reload schema';
