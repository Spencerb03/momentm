-- ===========================================================================
-- MOMENTM database schema
-- Run in Supabase dashboard → SQL Editor → New query → paste → Run.
-- Safe to run more than once (it skips/replaces what already exists).
-- New tables are added to this file stage by stage.
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- Shared helper: keeps a row's updated_at current whenever it changes.
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


-- ---------------------------------------------------------------------------
-- habits (Stage 2)
-- One row per habit a user tracks. Progress entries will live in a separate
-- habit_logs table (Stage 3), so archiving a habit never loses history.
-- ---------------------------------------------------------------------------
create table if not exists public.habits (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid()
                   references auth.users (id) on delete cascade,

  name           text not null check (char_length(btrim(name)) between 1 and 80),
  -- A preset key (exercise, hydration, reading, nutrition, sleep, general)
  -- or a custom name the user typed.
  category       text not null default 'general'
                   check (char_length(btrim(category)) between 1 and 40),

  -- checkbox = done / not done; numeric = an amount (minutes, ounces, ...)
  tracking_type  text not null check (tracking_type in ('checkbox', 'numeric')),
  -- at_least = minimum goal (read ≥ 30 min); at_most = maximum goal (screen time ≤ 2 h)
  goal_direction text not null default 'at_least'
                   check (goal_direction in ('at_least', 'at_most')),
  -- Goal per period. Checkbox daily = 1; checkbox weekly = times per week;
  -- numeric = the amount.
  target         numeric(10, 2) not null default 1 check (target >= 0),
  unit           text check (unit is null or char_length(unit) <= 20),
  frequency      text not null default 'daily' check (frequency in ('daily', 'weekly')),

  archived_at    timestamptz,               -- null = active
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  -- A minimum goal of 0 would always be met, so require > 0 for at_least.
  constraint habits_target_positive_for_minimum
    check (goal_direction = 'at_most' or target > 0)
);

create index if not exists habits_user_idx on public.habits (user_id, created_at);

drop trigger if exists habits_set_updated_at on public.habits;
create trigger habits_set_updated_at
  before update on public.habits
  for each row execute function public.set_updated_at();

-- Row Level Security: each signed-in user can only see and change their own habits.
alter table public.habits enable row level security;

drop policy if exists "Users can read their own habits" on public.habits;
create policy "Users can read their own habits"
  on public.habits for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can add their own habits" on public.habits;
create policy "Users can add their own habits"
  on public.habits for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own habits" on public.habits;
create policy "Users can update their own habits"
  on public.habits for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own habits" on public.habits;
create policy "Users can delete their own habits"
  on public.habits for delete to authenticated
  using ((select auth.uid()) = user_id);
