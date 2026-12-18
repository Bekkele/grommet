-- ==========================================================
-- 018: Hobbies, pets and electronics as thing types
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- How it works:
--   * Things can now be a vehicle, home, other, hobby, pet or
--     electronics.
--   * Every type except vehicle needs a name (the existing
--     home_and_other_need_name rule already covers new types).
--   * New optional details:
--       pets:        species (e.g. "Dog · Labrador"), born_on
--       electronics: serial_number, warranty_until
--     (electronics also use the existing brand and model).
--   * Records (expenses) work the same on every type. Mileage
--     stays vehicle-only (the trigger from 005 refuses it).
--   * Nothing about who can see what changes: the same household
--     rules apply to every type and every column.
-- ==========================================================

alter table public.assets drop constraint assets_type_check;
alter table public.assets add constraint assets_type_check
  check (type in ('vehicle', 'home', 'other', 'hobby', 'pet', 'electronics'));

alter table public.assets
  add column species        text,
  add column born_on        date,
  add column serial_number  text,
  add column warranty_until date;

alter table public.assets
  add constraint species_length       check (species is null or char_length(species) <= 60),
  add constraint serial_number_length check (serial_number is null or char_length(serial_number) <= 100),
  add constraint born_on_sensible     check (born_on is null or born_on between '1950-01-01' and '2100-12-31'),
  add constraint warranty_sensible    check (warranty_until is null or warranty_until between '1990-01-01' and '2100-12-31');

notify pgrst, 'reload schema';
