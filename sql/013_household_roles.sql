-- ==========================================================
-- 013: Household roles (admin and member)
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- How it works:
--   * Every member is an "admin" or a "member".
--   * Whoever creates a household is its admin.
--   * Admins can remove people, make someone else admin,
--     and reset (cancel) the household's unused invite codes.
--   * Anyone can leave, but the last admin has to make someone
--     else admin first.
--   * There are still NO insert/update/delete rules on
--     household_members, so nobody can change a role or remove
--     someone by writing to the table directly. The functions
--     below are the only way, and each checks your role.
-- ==========================================================


-- ---------- New column: role ----------
alter table public.household_members
  add column role text not null default 'member'
  check (role in ('admin', 'member'));

-- Existing households: the person who created it becomes admin.
update public.household_members m
set role = 'admin'
from public.households h
where h.id = m.household_id
  and h.created_by = m.user_id;

-- If a household's creator isn't in it any more, the person who
-- joined first becomes admin, so every household has one.
update public.household_members m
set role = 'admin'
where m.user_id = (
  select first.user_id
  from public.household_members first
  where first.household_id = m.household_id
  order by first.joined_at, first.user_id
  limit 1
)
and not exists (
  select 1 from public.household_members a
  where a.household_id = m.household_id and a.role = 'admin'
);


-- ---------- Helper: am I an admin of my household? ----------
create function public.i_am_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_members
    where user_id = auth.uid() and role = 'admin'
  );
$$;


-- ---------- Updated: a new household's creator is its admin ----------
create or replace function public.ensure_household()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in.';
  end if;

  v_household_id := public.my_household_id();

  if v_household_id is null then
    insert into public.households (name, created_by)
    values ('My household', auth.uid())
    returning id into v_household_id;

    insert into public.household_members (household_id, user_id, role)
    values (v_household_id, auth.uid(), 'admin');
  end if;

  return v_household_id;
end;
$$;


-- ---------- Function: list my household's members ----------
-- Emails live in auth.users, which the app can't read, so this
-- function looks them up, only for people in YOUR household.
create function public.list_members()
returns table (user_id uuid, email text, role text, joined_at timestamptz, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, u.email::text, m.role, m.joined_at, m.user_id = auth.uid()
  from public.household_members m
  join auth.users u on u.id = m.user_id
  where m.household_id = public.my_household_id()
  order by m.role = 'admin' desc, m.joined_at;
$$;


-- ---------- Function: remove someone (admins only) ----------
create function public.remove_member(member_id uuid)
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

  -- Their unused invite codes would still let people in, so cancel them.
  delete from public.household_invites
  where household_id = v_household_id and created_by = member_id and used_at is null;
end;
$$;


-- ---------- Function: make someone admin (admins only) ----------
create function public.make_admin(member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household_id uuid := public.my_household_id();
begin
  perform 1 from public.households where id = v_household_id for update;

  if not public.i_am_admin() then
    raise exception 'Only an admin can make someone admin.';
  end if;

  update public.household_members
  set role = 'admin'
  where user_id = member_id and household_id = v_household_id;

  if not found then
    raise exception 'That person isn''t in your household.';
  end if;
end;
$$;


-- ---------- Function: leave my household ----------
-- You get a new, empty household the next time the app loads.
create function public.leave_household()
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

  -- Your unused invite codes would still let people in, so cancel them.
  delete from public.household_invites
  where household_id = v_household_id and created_by = auth.uid() and used_at is null;
end;
$$;


-- ---------- Function: reset invite codes (admins only) ----------
-- Cancels every unused code, so old codes stop working.
-- Returns how many were cancelled.
create function public.reset_invites()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not public.i_am_admin() then
    raise exception 'Only an admin can reset invite codes.';
  end if;

  delete from public.household_invites
  where household_id = public.my_household_id()
    and used_at is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;


-- ---------- Who may call the functions ----------
revoke execute on function public.i_am_admin()          from public, anon;
revoke execute on function public.list_members()        from public, anon;
revoke execute on function public.remove_member(uuid)   from public, anon;
revoke execute on function public.make_admin(uuid)      from public, anon;
revoke execute on function public.leave_household()     from public, anon;
revoke execute on function public.reset_invites()       from public, anon;

grant execute on function public.i_am_admin()           to authenticated;
grant execute on function public.list_members()         to authenticated;
grant execute on function public.remove_member(uuid)    to authenticated;
grant execute on function public.make_admin(uuid)       to authenticated;
grant execute on function public.leave_household()      to authenticated;
grant execute on function public.reset_invites()        to authenticated;

-- Tell the API about the new functions and column.
notify pgrst, 'reload schema';
