-- ==========================================================
-- 012: Reminders — repeating maintenance tasks for an asset
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 002 (assets) to have been run first.
--
-- A reminder repeats by time (every X months), by mileage
-- (every X km, vehicles only), or both. The app works out when
-- it's next due and stores that, so the "Due soon" list is simple:
--   due soon = next_due_on within 30 days,
--              or the car is within 1,000 km of next_due_km.
-- ==========================================================

create table public.reminders (
  id            uuid primary key default gen_random_uuid(),

  -- Filled in automatically with the signed-in user's household.
  household_id  uuid not null default public.my_household_id()
                references public.households (id) on delete cascade,

  -- Deleting an asset deletes its reminders too.
  asset_id      uuid not null references public.assets (id) on delete cascade,

  title         text not null,
  every_months  int,      -- repeat by time
  every_km      int,      -- repeat by mileage (vehicles only)
  next_due_on   date,     -- when it's next due by time
  next_due_km   int,      -- the mileage it's next due at

  created_at    timestamptz not null default now(),

  constraint reminder_has_title check (length(trim(title)) > 0),
  -- It has to repeat somehow: by months, by km, or both.
  constraint reminder_repeats check (every_months is not null or every_km is not null),
  constraint reminder_months_positive check (every_months is null or every_months between 1 and 120),
  constraint reminder_km_positive check (every_km is null or every_km > 0),
  constraint reminder_due_km_not_negative check (next_due_km is null or next_due_km >= 0),
  -- Each way of repeating needs its "next due" value.
  constraint reminder_months_has_date check (every_months is null or next_due_on is not null),
  constraint reminder_km_has_mileage check (every_km is null or next_due_km is not null)
);

create index reminders_asset_id_idx on public.reminders (asset_id);
create index reminders_household_id_idx on public.reminders (household_id);


-- ---------- Mileage reminders only on vehicles ----------
-- Same idea as records (005): the database refuses km on a home or other asset.
create or replace function public.reminder_km_only_on_vehicles()
returns trigger
language plpgsql
as $$
begin
  if (new.every_km is not null or new.next_due_km is not null)
     and (select type from public.assets where id = new.asset_id) is distinct from 'vehicle' then
    raise exception 'Only vehicle reminders can repeat by km.';
  end if;
  return new;
end;
$$;

create trigger reminders_km_only_on_vehicles
  before insert or update on public.reminders
  for each row execute function public.reminder_km_only_on_vehicles();


-- ---------- Row-level security ----------
alter table public.reminders enable row level security;

revoke all on public.reminders from anon;

-- See your household's reminders.
create policy "Members can see their household's reminders"
  on public.reminders for select
  to authenticated
  using (household_id = public.my_household_id());

-- Add reminders, only to an asset in your own household.
create policy "Members can add reminders to their household's assets"
  on public.reminders for insert
  to authenticated
  with check (
    household_id = public.my_household_id()
    and exists (
      select 1 from public.assets a
      where a.id = reminders.asset_id
        and a.household_id = public.my_household_id()
    )
  );

-- Edit reminders, and they must stay on an asset in your household.
create policy "Members can edit their household's reminders"
  on public.reminders for update
  to authenticated
  using (household_id = public.my_household_id())
  with check (
    household_id = public.my_household_id()
    and exists (
      select 1 from public.assets a
      where a.id = reminders.asset_id
        and a.household_id = public.my_household_id()
    )
  );

-- Delete your household's reminders.
create policy "Members can delete their household's reminders"
  on public.reminders for delete
  to authenticated
  using (household_id = public.my_household_id());

-- So the app sees the new table straight away.
notify pgrst, 'reload schema';
