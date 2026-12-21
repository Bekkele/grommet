-- ==========================================================
-- 028: feedback — bug reports and ideas sent from the app
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- How it works:
--   * "Send feedback" (footer and the account ⋯ menu) adds one row:
--     the kind (bug, idea or other), the message, and details the app
--     fills in itself: app version, page, browser and screen size,
--     and whether Grommet was opened as an installed app.
--   * People can send feedback for themselves only, and can't read,
--     change or delete it afterwards.
--   * Grommet admins list it with admin_list_feedback() (newest first,
--     with who sent it) and mark it done or new again with
--     admin_set_feedback_done().
-- ==========================================================

create table public.feedback (
  id              uuid primary key default gen_random_uuid(),

  -- Filled in automatically from the signed-in user.
  household_id    uuid not null default public.my_household_id()
                  references public.households (id) on delete cascade,
  user_id         uuid default auth.uid() references auth.users (id) on delete set null,

  kind            text not null check (kind in ('bug', 'idea', 'other')),
  message         text not null check (char_length(btrim(message)) between 1 and 2000),

  -- Filled in by the app, to help reproduce bugs.
  app_version     text check (char_length(app_version) <= 20),
  page            text check (char_length(page) <= 200),
  browser         text check (char_length(browser) <= 300),
  screen_size     text check (char_length(screen_size) <= 20),
  installed       boolean,

  done_at         timestamptz,   -- set by an admin once it's dealt with
  created_at      timestamptz not null default now()
);

create index feedback_created_at_idx on public.feedback (created_at desc);


-- ---------- Row-level security ----------
alter table public.feedback enable row level security;

revoke all on public.feedback from anon;

-- Send feedback for yourself and your own household only.
-- (done_at can't be set when sending: only admins mark it done.)
create policy "Members can send feedback"
  on public.feedback for insert
  to authenticated
  with check (
    household_id = public.my_household_id()
    and user_id = auth.uid()
    and done_at is null
  );

-- No select, update or delete rules: only the admin functions below.


-- ---------- For Grommet admins ----------
create or replace function public.admin_list_feedback()
returns table (
  id uuid,
  kind text,
  message text,
  app_version text,
  page text,
  browser text,
  screen_size text,
  installed boolean,
  done_at timestamptz,
  created_at timestamptz,
  email text,
  display_name text,
  household_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Only Grommet admins can see this.';
  end if;

  return query
  select f.id, f.kind, f.message, f.app_version, f.page, f.browser, f.screen_size,
         f.installed, f.done_at, f.created_at,
         u.email::text, p.display_name, h.name
  from public.feedback f
  left join auth.users u on u.id = f.user_id
  left join public.profiles p on p.user_id = f.user_id
  left join public.households h on h.id = f.household_id
  order by (f.done_at is null) desc, f.created_at desc
  limit 200;
end;
$$;

-- Mark feedback done (true) or new again (false).
create or replace function public.admin_set_feedback_done(feedback_id uuid, is_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Only Grommet admins can do this.';
  end if;

  update public.feedback
  set done_at = case when is_done then now() else null end
  where id = feedback_id;
end;
$$;

revoke execute on function public.admin_list_feedback() from public, anon;
grant execute on function public.admin_list_feedback() to authenticated;
revoke execute on function public.admin_set_feedback_done(uuid, boolean) from public, anon;
grant execute on function public.admin_set_feedback_done(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
