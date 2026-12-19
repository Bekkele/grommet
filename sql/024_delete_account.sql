-- ==========================================================
-- 024: delete my account
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- delete_my_account() deletes the signed-in person's account.
--
-- Alone in your household: the household goes too, with everything
--   in it (things, records, line items, reminders, invites, usage).
--   Receipt files can only be deleted through the Storage API, so the
--   app deletes your things and their receipt files first; this
--   refuses while any record still points to a receipt, so no file is
--   left behind by mistake.
-- Sharing a household: only your account goes. The household keeps
--   everything; records you added show "Added by a former member".
--   Like leaving, the only admin must make someone else admin first.
--
-- Deleting the account also removes your name (profiles), your
-- membership and your sign-in (Google link, sessions): those tables
-- are set to go with the account (on delete cascade).
-- ==========================================================

create function public.delete_my_account()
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
      -- Your unused invite codes would still let people in.
      delete from public.household_invites
      where household_id = v_household_id and created_by = v_user_id and used_at is null;
    end if;
  end if;

  delete from auth.users where id = v_user_id;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
