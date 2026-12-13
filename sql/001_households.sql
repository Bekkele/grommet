-- ==========================================================
-- 001: Households, members and invite codes
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- How it works:
--   * Every user belongs to exactly one household.
--   * Row-level security (RLS) means you only ever see rows
--     for your own household.
--   * The app never writes to these tables directly. It calls
--     three functions instead (ensure_household, create_invite,
--     join_household), which check the rules for us.
-- ==========================================================


-- ---------- Tables ----------

-- A household (for example "Hamilton home").
create table public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'My household',
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

-- Who belongs to which household.
-- user_id is the primary key, so a user can only be in ONE household.
create table public.household_members (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  household_id  uuid not null references public.households (id) on delete cascade,
  joined_at     timestamptz not null default now()
);

create index household_members_household_id_idx
  on public.household_members (household_id);

-- Invite codes. Each code works once and expires after 7 days.
create table public.household_invites (
  code          text primary key,
  household_id  uuid not null references public.households (id) on delete cascade,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '7 days',
  used_by       uuid references auth.users (id) on delete set null,
  used_at       timestamptz
);

create index household_invites_household_id_idx
  on public.household_invites (household_id);


-- ---------- Helper: which household am I in? ----------
-- "security definer" lets this function read household_members
-- without tripping over the RLS rules below (which use it).
create function public.my_household_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select household_id
  from public.household_members
  where user_id = auth.uid();
$$;


-- ---------- Row-level security ----------
alter table public.households        enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invites enable row level security;

-- Signed-out visitors get nothing at all.
revoke all on public.households, public.household_members, public.household_invites from anon;

-- Read-only rules: you can see your own household's rows.
-- There are no insert/update/delete rules, so direct writes are
-- blocked. All changes go through the functions below.
create policy "Members can see their household"
  on public.households for select
  to authenticated
  using (id = public.my_household_id());

create policy "Members can see who is in their household"
  on public.household_members for select
  to authenticated
  using (household_id = public.my_household_id());

create policy "Members can see their household's invites"
  on public.household_invites for select
  to authenticated
  using (household_id = public.my_household_id());


-- ---------- Function: make sure I have a household ----------
-- Called after every sign-in. Creates a household the first time,
-- and just returns the existing one after that.
create function public.ensure_household()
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

    insert into public.household_members (household_id, user_id)
    values (v_household_id, auth.uid());
  end if;

  return v_household_id;
end;
$$;


-- ---------- Function: create an invite code ----------
-- Returns an 8-character code like "3F9A1C0B".
create function public.create_invite()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household_id uuid := public.my_household_id();
  v_code text;
begin
  if v_household_id is null then
    raise exception 'You are not in a household yet.';
  end if;

  -- 8 random characters taken from a securely generated random ID.
  v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  insert into public.household_invites (code, household_id, created_by)
  values (v_code, v_household_id, auth.uid());

  return v_code;
end;
$$;


-- ---------- Function: join a household with a code ----------
-- Moves you into the inviter's household. If you were alone in
-- your old household, that old household is deleted.
create function public.join_household(invite_code text)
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

    delete from public.household_members where user_id = auth.uid();
    delete from public.households where id = v_old_household_id;
  end if;

  insert into public.household_members (household_id, user_id)
  values (v_invite.household_id, auth.uid());

  update public.household_invites
  set used_by = auth.uid(), used_at = now()
  where code = v_invite.code;

  return v_invite.household_id;
end;
$$;


-- ---------- Who may call the functions ----------
-- Only signed-in users. Nobody else.
revoke execute on function public.my_household_id()        from public, anon;
revoke execute on function public.ensure_household()       from public, anon;
revoke execute on function public.create_invite()          from public, anon;
revoke execute on function public.join_household(text)     from public, anon;

grant execute on function public.my_household_id()         to authenticated;
grant execute on function public.ensure_household()        to authenticated;
grant execute on function public.create_invite()           to authenticated;
grant execute on function public.join_household(text)      to authenticated;
