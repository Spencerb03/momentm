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


-- ---------------------------------------------------------------------------
-- habit_logs (Stage 3)
-- One row per habit per day. `value` is the day's total:
--   checkbox habits → 1 = done (unchecking deletes the row)
--   numeric habits  → the amount (0 is allowed, e.g. "0 drinks" for a max goal)
-- log_date is the user's LOCAL calendar date, set by the app.
-- updated_at shows when an entry was last changed (e.g. a past day fixed later).
-- ---------------------------------------------------------------------------
create table if not exists public.habit_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid()
                references auth.users (id) on delete cascade,
  habit_id    uuid not null references public.habits (id) on delete cascade,
  log_date    date not null,
  value       numeric(10, 2) not null default 0 check (value >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Only one entry per habit per day (the app updates it instead of adding more).
  constraint habit_logs_one_per_day unique (habit_id, log_date)
);

create index if not exists habit_logs_user_date_idx on public.habit_logs (user_id, log_date);

drop trigger if exists habit_logs_set_updated_at on public.habit_logs;
create trigger habit_logs_set_updated_at
  before update on public.habit_logs
  for each row execute function public.set_updated_at();

alter table public.habit_logs enable row level security;

drop policy if exists "Users can read their own logs" on public.habit_logs;
create policy "Users can read their own logs"
  on public.habit_logs for select to authenticated
  using ((select auth.uid()) = user_id);

-- Adding/changing a log also requires the habit itself to belong to the user.
drop policy if exists "Users can add logs to their own habits" on public.habit_logs;
create policy "Users can add logs to their own habits"
  on public.habit_logs for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.habits h
                where h.id = habit_id and h.user_id = (select auth.uid()))
  );

drop policy if exists "Users can update their own logs" on public.habit_logs;
create policy "Users can update their own logs"
  on public.habit_logs for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.habits h
                where h.id = habit_id and h.user_id = (select auth.uid()))
  );

drop policy if exists "Users can delete their own logs" on public.habit_logs;
create policy "Users can delete their own logs"
  on public.habit_logs for delete to authenticated
  using ((select auth.uid()) = user_id);


-- ---------------------------------------------------------------------------
-- workouts (Stage 4)
-- Manually logged workout sessions. Optional fields are null when not given.
-- ---------------------------------------------------------------------------
create table if not exists public.workouts (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid()
                      references auth.users (id) on delete cascade,
  workout_date      date not null,             -- user's local calendar date
  activity          text not null check (activity in ('swim', 'walk', 'run', 'cycle', 'strength')),
  duration_minutes  integer not null check (duration_minutes between 1 and 600),
  distance          numeric(8, 2) check (distance is null or distance > 0),
  distance_unit     text check (distance_unit is null or distance_unit in ('mi', 'km', 'yd', 'm')),
  setting           text check (setting is null or setting in ('indoor', 'outdoor')),
  difficulty        smallint check (difficulty is null or difficulty between 1 and 5),
  enjoyment         smallint check (enjoyment is null or enjoyment between 1 and 5),
  notes             text check (notes is null or char_length(notes) <= 1000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  -- A distance needs a unit (and a unit needs a distance).
  constraint workouts_distance_has_unit check ((distance is null) = (distance_unit is null))
);

create index if not exists workouts_user_date_idx on public.workouts (user_id, workout_date desc);

drop trigger if exists workouts_set_updated_at on public.workouts;
create trigger workouts_set_updated_at
  before update on public.workouts
  for each row execute function public.set_updated_at();

alter table public.workouts enable row level security;

drop policy if exists "Users can read their own workouts" on public.workouts;
create policy "Users can read their own workouts"
  on public.workouts for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can add their own workouts" on public.workouts;
create policy "Users can add their own workouts"
  on public.workouts for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own workouts" on public.workouts;
create policy "Users can update their own workouts"
  on public.workouts for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own workouts" on public.workouts;
create policy "Users can delete their own workouts"
  on public.workouts for delete to authenticated
  using ((select auth.uid()) = user_id);
