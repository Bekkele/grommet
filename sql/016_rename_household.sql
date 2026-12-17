-- ==========================================================
-- 016: Rename your household (admins only)
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- How it works:
--   * Households are only changed through functions (there are
--     no update rules on the households table), so renaming is a
--     function too.
--   * Only an admin of the household can rename it.
--   * Spaces at the start and end are trimmed. The name must be
--     1 to 40 characters.
-- ==========================================================

create function public.rename_household(new_name text)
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
  set name = v_name
  where id = public.my_household_id();

  return v_name;
end;
$$;

revoke execute on function public.rename_household(text) from public, anon;
grant execute on function public.rename_household(text) to authenticated;

notify pgrst, 'reload schema';
