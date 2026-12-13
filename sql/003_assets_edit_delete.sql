-- ==========================================================
-- 003: Let household members edit and delete their assets
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 002_assets.sql to have been run first.
-- ==========================================================

-- Edit: only your household's assets, and you can't move an
-- asset into someone else's household.
create policy "Members can edit their household's assets"
  on public.assets for update
  to authenticated
  using (household_id = public.my_household_id())
  with check (household_id = public.my_household_id());

-- Delete: only your household's assets.
create policy "Members can delete their household's assets"
  on public.assets for delete
  to authenticated
  using (household_id = public.my_household_id());
