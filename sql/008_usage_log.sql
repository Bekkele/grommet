-- ==========================================================
-- 008: usage_log — one row per AI call, to track cost
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Needs 001_households.sql to have been run first.
--
-- The read-receipt Edge Function adds a row after every call to
-- Gemini, using the numbers Gemini sends back (usageMetadata).
-- ==========================================================

create table public.usage_log (
  id               uuid primary key default gen_random_uuid(),

  -- Filled in automatically from the signed-in user.
  household_id     uuid not null default public.my_household_id()
                   references public.households (id) on delete cascade,
  user_id          uuid default auth.uid() references auth.users (id) on delete set null,

  function_name    text not null,           -- e.g. 'read-receipt'
  model            text not null,           -- e.g. 'gemini-3.8-flash'
  prompt_tokens    int  not null default 0, -- what we sent (text + image)
  output_tokens    int  not null default 0, -- the answer
  thinking_tokens  int  not null default 0, -- the model's hidden "thinking", billed like output
  total_tokens     int  not null default 0,
  receipt_path     text,                    -- which file was read

  created_at       timestamptz not null default now()
);

create index usage_log_household_id_idx on public.usage_log (household_id);


-- ---------- Row-level security ----------
alter table public.usage_log enable row level security;

revoke all on public.usage_log from anon;

-- See your household's usage.
create policy "Members can see their household's usage"
  on public.usage_log for select
  to authenticated
  using (household_id = public.my_household_id());

-- The Edge Function adds rows as the signed-in user, so rows can
-- only be added for yourself and your own household.
create policy "Members can log their own usage"
  on public.usage_log for insert
  to authenticated
  with check (
    household_id = public.my_household_id()
    and user_id = auth.uid()
  );

-- No update or delete rules: the log can't be changed afterwards.
