-- ==========================================================
-- 006: Keep a vehicle's current mileage up to date
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 001–005 to have been run first.
--
-- When a record is added or edited with a mileage HIGHER than the
-- vehicle's current mileage (or the vehicle has none yet), the
-- vehicle's mileage is raised to match. It never goes down.
-- ==========================================================

create function public.raise_vehicle_mileage()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.mileage_km is not null then
    update public.assets
    set mileage_km = new.mileage_km
    where id = new.asset_id
      and type = 'vehicle'
      and (mileage_km is null or mileage_km < new.mileage_km);
  end if;
  return new;
end;
$$;

-- "after": runs once the record has been saved successfully.
create trigger maintenance_records_raise_vehicle_mileage
  after insert or update of mileage_km on public.maintenance_records
  for each row execute function public.raise_vehicle_mileage();
