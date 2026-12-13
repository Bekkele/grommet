-- ==========================================================
-- 005: Edit and delete maintenance records, and only allow
--      mileage on records for vehicles.
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 001–004 to have been run first.
-- ==========================================================


-- ---------- Edit and delete rules ----------

-- Edit: only your household's records, and a record can only point
-- at an asset in your household.
create policy "Members can edit their household's records"
  on public.maintenance_records for update
  to authenticated
  using (household_id = public.my_household_id())
  with check (
    household_id = public.my_household_id()
    and exists (
      select 1 from public.assets
      where assets.id = maintenance_records.asset_id
        and assets.household_id = public.my_household_id()
    )
  );

-- Delete: only your household's records.
create policy "Members can delete their household's records"
  on public.maintenance_records for delete
  to authenticated
  using (household_id = public.my_household_id());


-- ---------- Mileage only on vehicle records ----------
-- A normal "check" rule can only look at its own row, but here we
-- need to look up the asset's type. So we use a trigger: a small
-- function that runs automatically before every insert or edit.
create function public.check_record_mileage()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.mileage_km is not null and (
    select type from public.assets where id = new.asset_id
  ) is distinct from 'vehicle' then
    raise exception 'Mileage can only be added to records for vehicles.';
  end if;
  return new;
end;
$$;

create trigger maintenance_records_check_mileage
  before insert or update on public.maintenance_records
  for each row execute function public.check_record_mileage();
