-- ==========================================================
-- 019: Your own name
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- How it works:
--   * A new "profiles" table holds one row per person with the
--     name they chose. It belongs to the person, not the household,
--     so it follows them if they join another household.
--   * Row-level security is on. You can read only your own row
--     directly; nobody can write to it directly.
--   * set_my_name(new_name) is the only way to change it: spaces at
--     the start and end are trimmed, 1 to 40 characters. An empty
--     name clears it (the app then shows your email instead).
--   * list_members now also returns each member's name, so people
--     in your household see it. Nobody outside your household does.
--   * Deleting an account deletes its profile.
-- ==========================================================

create table public.profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  updated_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "You can read your own profile"
  on public.profiles for select
  to authenticated
  using (user_id = auth.uid());

-- No insert, update or delete policies: only set_my_name writes here.


-- ---------- Function: set (or clear) your own name ----------
create function public.set_my_name(new_name text)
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

  if char_length(v_name) > 40 then
    raise exception 'Use 40 characters or fewer.';
  end if;

  -- Empty: remove the name, so your email shows again.
  if v_name = '' then
    delete from public.profiles where user_id = auth.uid();
    return null;
  end if;

  insert into public.profiles (user_id, display_name)
  values (auth.uid(), v_name)
  on conflict (user_id) do update
    set display_name = excluded.display_name, updated_at = now();

  return v_name;
end;
$$;

revoke execute on function public.set_my_name(text) from public, anon;
grant execute on function public.set_my_name(text) to authenticated;


-- ---------- list_members now includes names ----------
-- Its columns change, so it has to be dropped and made again.
drop function public.list_members();

create function public.list_members()
returns table (user_id uuid, email text, display_name text, role text, joined_at timestamptz, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, u.email::text, p.display_name, m.role, m.joined_at, m.user_id = auth.uid()
  from public.household_members m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.user_id = m.user_id
  where m.household_id = public.my_household_id()
  order by m.role = 'admin' desc, m.joined_at;
$$;

revoke execute on function public.list_members() from public, anon;
grant execute on function public.list_members() to authenticated;

notify pgrst, 'reload schema';
