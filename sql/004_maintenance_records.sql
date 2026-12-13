-- ==========================================================
-- 004: Maintenance records (what was done to an asset, when)
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 001–003 to have been run first.
-- ==========================================================

create table public.maintenance_records (
  id            uuid primary key default gen_random_uuid(),

  -- Filled in automatically with the signed-in user's household.
  household_id  uuid not null default public.my_household_id()
                references public.households (id) on delete cascade,

  -- Deleting an asset deletes its records too.
  asset_id      uuid not null references public.assets (id) on delete cascade,

  done_on       date not null,            -- stored as YYYY-MM-DD
  description   text not null,            -- what was done
  cost          numeric(10, 2),           -- in CAD, e.g. 89.99
  shop          text,                     -- shop or person who did it
  mileage_km    int,                      -- vehicles only
  notes         text,

  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),

  constraint cost_not_negative    check (cost is null or cost >= 0),
  constraint mileage_not_negative check (mileage_km is null or mileage_km >= 0)
);

create index maintenance_records_asset_id_idx on public.maintenance_records (asset_id);
create index maintenance_records_household_id_idx on public.maintenance_records (household_id);


-- ---------- Row-level security ----------
alter table public.maintenance_records enable row level security;

revoke all on public.maintenance_records from anon;

-- See your household's records.
create policy "Members can see their household's records"
  on public.maintenance_records for select
  to authenticated
  using (household_id = public.my_household_id());

-- Add records, but only to your own household AND only for an
-- asset that belongs to your household.
create policy "Members can add records to their household's assets"
  on public.maintenance_records for insert
  to authenticated
  with check (
    household_id = public.my_household_id()
    and exists (
      select 1 from public.assets
      where assets.id = maintenance_records.asset_id
        and assets.household_id = public.my_household_id()
    )
  );

-- No update or delete rules yet, so editing and deleting records
-- are blocked until we build those features.
