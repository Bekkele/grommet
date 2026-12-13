-- ==========================================================
-- 011: Line items — each thing bought on a receipt, as its own row
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 004 and 009 to have been run first.
--
-- e.g. one oil-change record can have two line items:
--   "Synthetic oil change" $69.99 and "Oil filter" $9.65.
-- Later, line items will let one receipt be split across assets.
-- ==========================================================

create table public.record_line_items (
  id            uuid primary key default gen_random_uuid(),

  -- Filled in automatically with the signed-in user's household.
  household_id  uuid not null default public.my_household_id()
                references public.households (id) on delete cascade,

  -- Deleting a record deletes its line items too.
  record_id     uuid not null references public.maintenance_records (id) on delete cascade,

  description   text not null,
  cost          numeric(10, 2),           -- in CAD; optional
  position      int not null default 0,   -- keeps the receipt's order

  created_at    timestamptz not null default now(),

  constraint line_item_has_description check (length(trim(description)) > 0),
  constraint line_item_cost_not_negative check (cost is null or cost >= 0)
);

create index record_line_items_record_id_idx on public.record_line_items (record_id);
create index record_line_items_household_id_idx on public.record_line_items (household_id);


-- ---------- Row-level security ----------
alter table public.record_line_items enable row level security;

revoke all on public.record_line_items from anon;

-- See your household's line items.
create policy "Members can see their household's line items"
  on public.record_line_items for select
  to authenticated
  using (household_id = public.my_household_id());

-- Add line items, only to a record in your own household.
create policy "Members can add line items to their household's records"
  on public.record_line_items for insert
  to authenticated
  with check (
    household_id = public.my_household_id()
    and exists (
      select 1 from public.maintenance_records r
      where r.id = record_line_items.record_id
        and r.household_id = public.my_household_id()
    )
  );

-- Edit line items, and they must stay on a record in your household.
create policy "Members can edit their household's line items"
  on public.record_line_items for update
  to authenticated
  using (household_id = public.my_household_id())
  with check (
    household_id = public.my_household_id()
    and exists (
      select 1 from public.maintenance_records r
      where r.id = record_line_items.record_id
        and r.household_id = public.my_household_id()
    )
  );

-- Delete your household's line items.
create policy "Members can delete their household's line items"
  on public.record_line_items for delete
  to authenticated
  using (household_id = public.my_household_id());

-- So the app sees the new table straight away.
notify pgrst, 'reload schema';
