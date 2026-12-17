-- ==========================================================
-- 015: Quantity and unit price on each line item
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 011 to have been run first.
--
-- e.g. "Wiper blade" × 2 at $17.50 each = $35.00.
--   quantity   = 2      (can be a decimal, e.g. 4.5 litres of oil)
--   unit_price = 17.50  (optional; price for one)
--   cost       = 35.00  (unchanged: still the line's total)
--
-- Items saved before this get quantity 1 and no unit price.
--
-- No new security rules: the line item policies from 011 already
-- cover every column, so only your household sees or edits them.
-- ==========================================================

alter table public.record_line_items
  add column quantity numeric(10, 3) not null default 1,
  add column unit_price numeric(10, 2),
  add constraint line_item_quantity_positive check (quantity > 0),
  add constraint line_item_unit_price_not_negative check (unit_price is null or unit_price >= 0);

-- So the app sees the new columns straight away.
notify pgrst, 'reload schema';
