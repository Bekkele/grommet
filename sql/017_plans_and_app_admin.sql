-- ==========================================================
-- 017: Free and Pro plans, and the Grommet admin (you)
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- How it works:
--   * Each household is on Free or Pro. Pro can have an end date
--     (a demo or trial) or none. Once the end date has passed, the
--     household counts as Free again; nothing has to run on a timer.
--   * A "scan" is one receipt read by the AI this month (a retry
--     of the same receipt counts once).
--   * app_admins lists the people who run Grommet (you). It has
--     NO rules at all, so the app can't read or change it: add
--     yourself by hand in the SQL Editor (see the end of this file).
--   * Only app admins can list every household or change a plan,
--     through the functions below. Households still can't change
--     their own plan: there are no update rules on households.
--   * Dates use Toronto time, so "today" matches Canada.
--   * Households can see their own plan and end date, but not
--     the admin's note about them.
-- ==========================================================


-- ---------- New columns on households ----------
alter table public.households
  add column plan text not null default 'free'
    check (plan in ('free', 'pro')),
  add column pro_until date,                -- last day of Pro; empty = no end date
  add column plan_note text
    check (plan_note is null or char_length(plan_note) <= 200),
  add column plan_changed_at timestamptz,
  add column plan_changed_by uuid references auth.users (id) on delete set null;


-- Households can read their own plan and end date, but not your
-- note or who changed it: those columns are for app admins only.
revoke select on public.households from authenticated;
grant select (id, name, created_by, created_at, plan, pro_until)
  on public.households to authenticated;


-- ---------- The people who run Grommet ----------
create table public.app_admins (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  added_at  timestamptz not null default now()
);

-- Row-level security on, with no rules: nobody can read or write it
-- from the app. Only the functions below look at it.
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;


-- ---------- Helpers ----------
-- Today in Canada (Toronto time).
create function public.today_in_canada()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Toronto')::date;
$$;

-- How many receipts a Free household can scan each month.
create function public.free_scan_limit()
returns int
language sql
immutable
set search_path = ''
as $$
  select 10;
$$;

-- Am I one of the people who run Grommet?
create function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid());
$$;

-- Is this household on Pro today?
create function public.household_is_pro(h public.households)
returns boolean
language sql
stable
set search_path = ''
as $$
  select h.plan = 'pro'
     and (h.pro_until is null or h.pro_until >= public.today_in_canada());
$$;

-- Receipts this household had read this month (each receipt once).
create function public.scans_this_month(target_household uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(distinct coalesce(receipt_path, id::text))::int
  from public.usage_log
  where household_id = target_household
    and function_name = 'read-receipt'
    and created_at >= date_trunc('month', now() at time zone 'America/Toronto') at time zone 'America/Toronto';
$$;


-- ---------- Function: my household's plan ----------
create function public.my_plan()
returns table (is_pro boolean, plan text, pro_until date, scans_this_month int, scan_limit int)
language sql
stable
security definer
set search_path = ''
as $$
  select public.household_is_pro(h),
         h.plan,
         h.pro_until,
         public.scans_this_month(h.id),
         case when public.household_is_pro(h) then null else public.free_scan_limit() end
  from public.households h
  where h.id = public.my_household_id();
$$;


-- ---------- Function: every household (app admins only) ----------
-- Who and how much only: no records, receipts or things.
create function public.admin_list_households()
returns table (
  household_id uuid, name text, created_at timestamptz,
  member_emails text, member_count int,
  plan text, pro_until date, is_pro boolean, plan_note text, plan_changed_at timestamptz,
  scans_this_month int, last_scan_at timestamptz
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
  select h.id, h.name, h.created_at,
         (select string_agg(u.email::text, ', ' order by m.joined_at)
            from public.household_members m join auth.users u on u.id = m.user_id
            where m.household_id = h.id),
         (select count(*)::int from public.household_members m where m.household_id = h.id),
         h.plan, h.pro_until, public.household_is_pro(h), h.plan_note, h.plan_changed_at,
         public.scans_this_month(h.id),
         (select max(l.created_at) from public.usage_log l
            where l.household_id = h.id and l.function_name = 'read-receipt')
  from public.households h
  order by h.created_at desc;
end;
$$;


-- ---------- Function: change a household's plan (app admins only) ----------
-- new_pro_until: the last day of Pro, or empty for no end date.
create function public.admin_set_plan(
  target_household uuid, new_plan text, new_pro_until date default null, note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Only Grommet admins can change plans.';
  end if;

  if new_plan not in ('free', 'pro') then
    raise exception 'Plan must be free or pro.';
  end if;

  if new_plan = 'pro' and new_pro_until is not null
     and new_pro_until < public.today_in_canada() then
    raise exception 'The end date is in the past.';
  end if;

  update public.households
  set plan = new_plan,
      pro_until = case when new_plan = 'pro' then new_pro_until end,
      plan_note = nullif(btrim(coalesce(note, '')), ''),
      plan_changed_at = now(),
      plan_changed_by = auth.uid()
  where id = target_household;

  if not found then
    raise exception 'That household doesn''t exist.';
  end if;
end;
$$;


-- ---------- Who can call what ----------
revoke execute on function public.is_app_admin()                          from public, anon;
revoke execute on function public.household_is_pro(public.households)     from public, anon;
revoke execute on function public.scans_this_month(uuid)                  from public, anon, authenticated;
revoke execute on function public.my_plan()                               from public, anon;
revoke execute on function public.admin_list_households()                 from public, anon;
revoke execute on function public.admin_set_plan(uuid, text, date, text)  from public, anon;

grant execute on function public.is_app_admin()                          to authenticated;
grant execute on function public.household_is_pro(public.households)     to authenticated;
grant execute on function public.my_plan()                               to authenticated;
grant execute on function public.admin_list_households()                 to authenticated;
grant execute on function public.admin_set_plan(uuid, text, date, text)  to authenticated;

notify pgrst, 'reload schema';

-- ---------- Make yourself the Grommet admin (once, by hand) ----------
-- insert into public.app_admins (user_id)
-- select id from auth.users where email = 'YOUR EMAIL HERE';
