-- ==========================================================
-- 021: Recent sign-ups, for Grommet admins
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- How it works:
--   * admin_list_signups() returns the 50 newest accounts: email,
--     when they signed up, their name (if set) and their household.
--   * Only Grommet admins (app_admins) can call it; everyone else
--     gets "Only Grommet admins can see this." Signed-out visitors
--     can't call it at all.
--   * It shows who and when only: no things, records or receipts.
--   * The app compares sign-up times with when you last opened the
--     admin screen (saved in your own account) to show "new" ones.
-- ==========================================================

create or replace function public.admin_list_signups()
returns table (email text, signed_up_at timestamptz, display_name text, household_name text)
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
         h.name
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

notify pgrst, 'reload schema';
