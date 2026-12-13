-- ==========================================================
-- 002: Assets (vehicles, home systems/appliances, other)
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 001_households.sql to have been run first.
--
-- One table holds all three types. Columns that don't apply
-- to a type are left empty (null).
--   vehicle: make, model, year, mileage_km
--   home:    name, location, brand, model
--   other:   name, notes
-- ==========================================================

create table public.assets (
  id            uuid primary key default gen_random_uuid(),

  -- Filled in automatically with the signed-in user's household.
  household_id  uuid not null default public.my_household_id()
                references public.households (id) on delete cascade,

  type          text not null check (type in ('vehicle', 'home', 'other')),

  name          text,          -- home + other
  make          text,          -- vehicle
  model         text,          -- vehicle + home
  year          int,           -- vehicle
  mileage_km    int,           -- vehicle (current mileage, in km)
  location      text,          -- home (e.g. "Basement")
  brand         text,          -- home
  notes         text,          -- other

  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),

  -- Each type must have its key fields filled in.
  constraint vehicle_needs_make_model_year check (
    type <> 'vehicle' or (make is not null and model is not null and year is not null)
  ),
  constraint home_and_other_need_name check (
    type = 'vehicle' or name is not null
  ),
  constraint year_is_sensible    check (year is null or year between 1900 and 2100),
  constraint mileage_not_negative check (mileage_km is null or mileage_km >= 0)
);

create index assets_household_id_idx on public.assets (household_id);


-- ---------- Row-level security ----------
alter table public.assets enable row level security;

revoke all on public.assets from anon;

-- See your household's assets.
create policy "Members can see their household's assets"
  on public.assets for select
  to authenticated
  using (household_id = public.my_household_id());

-- Add assets, but only to your own household.
create policy "Members can add assets to their household"
  on public.assets for insert
  to authenticated
  with check (household_id = public.my_household_id());

-- No update or delete rules yet, so editing and deleting are blocked
-- until we build those features.
