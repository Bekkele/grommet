-- ==========================================================
-- 027: scan_checks — how often people keep what the AI read
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- How it works:
--   * After a scan, the confirm screen shows what the AI read. When
--     the person taps Save, the app compares each field with what's
--     being saved and adds one row here: kept (true) or changed
--     (false) for each field, and counts for the line items.
--     Cancelling or skipping a scanned receipt adds a "cancelled" row.
--   * Only yes/no answers and counts are stored: no receipt text,
--     names, amounts or dates from the receipt.
--   * People can add rows for their own household only, and can't
--     read, change or delete them. Grommet admins see totals for each
--     model with admin_scan_accuracy(), never single rows.
--   * "Kept" means nobody changed it, not that it was right: a wrong
--     date nobody noticed still counts as kept.
-- ==========================================================

create table public.scan_checks (
  id              uuid primary key default gen_random_uuid(),

  -- Filled in automatically from the signed-in user.
  household_id    uuid not null default public.my_household_id()
                  references public.households (id) on delete cascade,
  user_id         uuid default auth.uid() references auth.users (id) on delete set null,

  model           text not null,                 -- e.g. 'gemini-3.8-flash'
  outcome         text not null check (outcome in ('saved', 'cancelled')),

  -- Saved scans: was each field kept as the AI read it?
  -- (Empty for cancelled scans. Location and km only for vehicles.)
  date_kept       boolean,
  title_kept      boolean,
  total_kept      boolean,
  shop_kept       boolean,
  location_kept   boolean,
  mileage_kept    boolean,

  -- Line items: how many the AI read, how many were saved unchanged,
  -- and how many the person added.
  items_read      int not null default 0 check (items_read >= 0),
  items_kept      int not null default 0 check (items_kept >= 0 and items_kept <= items_read),
  items_added     int not null default 0 check (items_added >= 0),

  created_at      timestamptz not null default now()
);

create index scan_checks_household_id_idx on public.scan_checks (household_id);


-- ---------- Row-level security ----------
alter table public.scan_checks enable row level security;

revoke all on public.scan_checks from anon;

-- Add rows for yourself and your own household only.
create policy "Members can add their own scan checks"
  on public.scan_checks for insert
  to authenticated
  with check (
    household_id = public.my_household_id()
    and user_id = auth.uid()
  );

-- No select, update or delete rules: nobody reads single rows,
-- and rows can't be changed afterwards.


-- ---------- Totals for Grommet admins ----------
-- One row per model: how many scans, how many saved, and for saved
-- scans how many kept each field. The app turns these into percentages.
create or replace function public.admin_scan_accuracy()
returns table (
  model text,
  scans bigint,
  saved bigint,
  date_kept bigint,
  title_kept bigint,
  total_kept bigint,
  shop_kept bigint,
  location_checked bigint,
  location_kept bigint,
  mileage_checked bigint,
  mileage_kept bigint,
  items_read bigint,
  items_kept bigint,
  items_added bigint,
  first_at timestamptz,
  last_at timestamptz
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
  select c.model,
         count(*),
         count(*) filter (where c.outcome = 'saved'),
         count(*) filter (where c.date_kept),
         count(*) filter (where c.title_kept),
         count(*) filter (where c.total_kept),
         count(*) filter (where c.shop_kept),
         count(c.location_kept),
         count(*) filter (where c.location_kept),
         count(c.mileage_kept),
         count(*) filter (where c.mileage_kept),
         coalesce(sum(c.items_read) filter (where c.outcome = 'saved'), 0)::bigint,
         coalesce(sum(c.items_kept) filter (where c.outcome = 'saved'), 0)::bigint,
         coalesce(sum(c.items_added) filter (where c.outcome = 'saved'), 0)::bigint,
         min(c.created_at),
         max(c.created_at)
  from public.scan_checks c
  group by c.model
  order by count(*) desc;
end;
$$;

revoke execute on function public.admin_scan_accuracy() from public, anon;
grant execute on function public.admin_scan_accuracy() to authenticated;

notify pgrst, 'reload schema';
