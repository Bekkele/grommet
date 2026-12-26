-- ==========================================================
-- 032: Last sign-in and last seen, for Grommet admins
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- How it works:
--   * admin_list_signups() (from 021) now also returns:
--       last_sign_in_at  when they last typed their password or used
--                        Google. People stay signed in, so this can be
--                        much older than their last visit.
--       last_seen_at     the latest sign of life: that sign-in, their
--                        open session being renewed (about once an hour
--                        while they use the app), adding a record, or
--                        scanning a receipt. So it's approximate.
--   * Still Grommet admins only, and still who and when only: no
--     things, records or receipts.
--   * Postgres can't add columns to an existing function, so it's
--     dropped and made again. begin/commit makes that all-or-nothing.
-- ==========================================================

begin;

drop function if exists public.admin_list_signups();

create function public.admin_list_signups()
returns table (
  email text,
  signed_up_at timestamptz,
  display_name text,
  household_name text,
  last_sign_in_at timestamptz,
  last_seen_at timestamptz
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
  select u.email::text,
         u.created_at,
         p.display_name,
         h.name,
         u.last_sign_in_at,
         -- greatest() skips the empty ones
         greatest(
           u.last_sign_in_at,
           -- refreshed_at has no time zone; Supabase stores it in UTC
           (select max(greatest(s.created_at, s.refreshed_at at time zone 'UTC'))
              from auth.sessions s where s.user_id = u.id),
           (select max(r.created_at) from public.maintenance_records r where r.created_by = u.id),
           (select max(l.created_at) from public.usage_log l where l.user_id = u.id)
         )
  from auth.users u
  left join public.profiles p on p.user_id = u.id
  left join public.household_members m on m.user_id = u.id
  left join public.households h on h.id = m.household_id
  order by u.created_at desc nulls last
  limit 50;
end;
$$;

revoke execute on function public.admin_list_signups() from public, anon;
grant execute on function public.admin_list_signups() to authenticated;

commit;

notify pgrst, 'reload schema';
