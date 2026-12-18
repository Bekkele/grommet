-- ==========================================================
-- 020: Medical as a thing type
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- How it works:
--   * Things can now also be "medical": one per person, for their
--     prescriptions, glasses, dental and other health costs.
--   * A medical thing needs a name (the person), like every type
--     except vehicle (the existing home_and_other_need_name rule).
--   * It can have a birth date, using the born_on column pets use.
--     People can be older than pets, so born_on now goes back to 1900.
--   * Mileage stays vehicle-only (the trigger from 005 refuses it).
--   * Nothing about who can see what changes: the same household
--     rules apply to every type and every column.
-- ==========================================================

alter table public.assets drop constraint assets_type_check;
alter table public.assets add constraint assets_type_check
  check (type in ('vehicle', 'home', 'other', 'hobby', 'pet', 'electronics', 'medical'));

alter table public.assets drop constraint born_on_sensible;
alter table public.assets add constraint born_on_sensible
  check (born_on is null or born_on between '1900-01-01' and '2100-12-31');

notify pgrst, 'reload schema';
