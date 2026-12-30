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


-- ---------------------------------------------------------------------------
-- Challenges (Stage 7)
-- challenges              one row per challenge attempt (one active at a time)
-- challenge_requirements  the daily checklist; habit_id links an item to a habit
-- challenge_checks        check-offs for UNLINKED items (linked items use habit_logs)
-- challenge_cheat_days    flexible mode: days excused entirely
-- ---------------------------------------------------------------------------
create table if not exists public.challenges (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid()
                        references auth.users (id) on delete cascade,
  name                text not null check (char_length(btrim(name)) between 1 and 80),
  length_days         integer not null check (length_days between 1 and 365),
  mode                text not null check (mode in ('hardcore', 'flexible')),
  cheat_days_allowed  integer not null default 0 check (cheat_days_allowed between 0 and 365),
  start_date          date not null,
  status              text not null default 'active'
                        check (status in ('active', 'completed', 'failed', 'ended')),
  ended_on            date,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Only one active challenge per user.
create unique index if not exists challenges_one_active
  on public.challenges (user_id) where status = 'active';

drop trigger if exists challenges_set_updated_at on public.challenges;
create trigger challenges_set_updated_at
  before update on public.challenges
  for each row execute function public.set_updated_at();

create table if not exists public.challenge_requirements (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid()
                  references auth.users (id) on delete cascade,
  challenge_id  uuid not null references public.challenges (id) on delete cascade,
  label         text not null check (char_length(btrim(label)) between 1 and 80),
  habit_id      uuid references public.habits (id) on delete set null,
  target        numeric check (target is null or target >= 0),
  sort_order    integer not null default 0
);

-- Challenge goal for a linked amount habit (e.g. 128 oz), used instead of
-- the habit's own target while the challenge is active.
alter table public.challenge_requirements
  add column if not exists target numeric check (target is null or target >= 0);

create table if not exists public.challenge_checks (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid()
                    references auth.users (id) on delete cascade,
  requirement_id  uuid not null references public.challenge_requirements (id) on delete cascade,
  check_date      date not null,
  created_at      timestamptz not null default now(),
  constraint challenge_checks_one_per_day unique (requirement_id, check_date)
);

create table if not exists public.challenge_cheat_days (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid()
                  references auth.users (id) on delete cascade,
  challenge_id  uuid not null references public.challenges (id) on delete cascade,
  day_date      date not null,
  constraint challenge_cheat_days_one_per_day unique (challenge_id, day_date)
);

alter table public.challenges enable row level security;
alter table public.challenge_requirements enable row level security;
alter table public.challenge_checks enable row level security;
alter table public.challenge_cheat_days enable row level security;

-- challenges: own rows only.
drop policy if exists "Users manage their own challenges" on public.challenges;
create policy "Users manage their own challenges"
  on public.challenges for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- requirements: own rows, attached to an own challenge, linked to an own habit (if any).
drop policy if exists "Users manage their own challenge requirements" on public.challenge_requirements;
create policy "Users manage their own challenge requirements"
  on public.challenge_requirements for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.challenges c
                where c.id = challenge_id and c.user_id = (select auth.uid()))
    and (habit_id is null or exists (select 1 from public.habits h
                where h.id = habit_id and h.user_id = (select auth.uid())))
  );

-- checks: own rows, for an own requirement.
drop policy if exists "Users manage their own challenge checks" on public.challenge_checks;
create policy "Users manage their own challenge checks"
  on public.challenge_checks for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.challenge_requirements r
                where r.id = requirement_id and r.user_id = (select auth.uid()))
  );

-- cheat days: own rows, for an own challenge.
drop policy if exists "Users manage their own cheat days" on public.challenge_cheat_days;
create policy "Users manage their own cheat days"
  on public.challenge_cheat_days for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.challenges c
                where c.id = challenge_id and c.user_id = (select auth.uid()))
  );


-- ---------------------------------------------------------------------------
-- Stage 8: workouts count toward habits; workout favorites
-- habits.workout_activities: null = workouts don't count; otherwise the
--   activities that count ('any' = every activity).
-- workouts.favorite: starred workouts appear in Favorites ("Log again").
-- ---------------------------------------------------------------------------
alter table public.habits
  add column if not exists workout_activities text[];

alter table public.habits drop constraint if exists habits_workout_activities_check;
alter table public.habits add constraint habits_workout_activities_check
  check (workout_activities is null
         or workout_activities <@ array['any', 'swim', 'walk', 'run', 'cycle', 'strength']::text[]);

alter table public.workouts
  add column if not exists favorite boolean not null default false;


-- ---------------------------------------------------------------------------
-- Stage 9: profile & settings (one row per user)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  user_id         uuid primary key default auth.uid()
                    references auth.users (id) on delete cascade,
  display_name    text check (display_name is null or char_length(display_name) <= 40),
  strength_level  text not null default 'intermediate'
                    check (strength_level in ('beginner', 'intermediate', 'advanced')),
  swim_level      text not null default 'intermediate'
                    check (swim_level in ('beginner', 'intermediate', 'advanced')),
  equipment       text not null default 'dumbbells'
                    check (equipment in ('bodyweight', 'dumbbells', 'gym')),
  avoid           text[] not null default '{}',
  distance_unit   text not null default 'mi' check (distance_unit in ('mi', 'km')),
  pool_unit       text not null default 'yd' check (pool_unit in ('yd', 'm')),
  height_cm       numeric check (height_cm is null or height_cm between 50 and 275),
  weight_kg       numeric check (weight_kg is null or weight_kg between 20 and 400),
  updated_at      timestamptz not null default now()
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "Users manage their own profile" on public.profiles;
create policy "Users manage their own profile"
  on public.profiles for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);


-- ---------------------------------------------------------------------------
-- Stage 10: daily journal (one entry per user per day)
-- ---------------------------------------------------------------------------
create table if not exists public.journal_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid()
                references auth.users (id) on delete cascade,
  entry_date  date not null,
  body        text not null default '' check (char_length(body) <= 5000),
  mood        smallint check (mood between 1 and 5),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint journal_entries_one_per_day unique (user_id, entry_date)
);

drop trigger if exists journal_entries_set_updated_at on public.journal_entries;
create trigger journal_entries_set_updated_at
  before update on public.journal_entries
  for each row execute function public.set_updated_at();

alter table public.journal_entries enable row level security;

drop policy if exists "Users manage their own journal" on public.journal_entries;
create policy "Users manage their own journal"
  on public.journal_entries for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);


-- ---------------------------------------------------------------------------
-- Stage 11: weekly workout schedule
-- planned_workouts: one-time (plan_date) or repeating (weekdays, 0 = Monday
--   … 6 = Sunday, from start_date on). Done-ness is calculated from logged
--   workouts, not stored.
-- planned_workout_skips: a repeating plan skipped on one date.
-- ---------------------------------------------------------------------------
create table if not exists public.planned_workouts (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid()
                      references auth.users (id) on delete cascade,
  activity          text not null check (activity in ('swim', 'walk', 'run', 'cycle', 'strength')),
  duration_minutes  integer check (duration_minutes is null or duration_minutes between 1 and 600),
  note              text check (note is null or char_length(note) <= 80),
  plan_date         date,
  weekdays          smallint[],
  start_date        date not null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint planned_workouts_one_kind check (
    (plan_date is not null and weekdays is null)
    or (plan_date is null and weekdays is not null and cardinality(weekdays) > 0
        and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[])
  )
);

drop trigger if exists planned_workouts_set_updated_at on public.planned_workouts;
create trigger planned_workouts_set_updated_at
  before update on public.planned_workouts
  for each row execute function public.set_updated_at();

create table if not exists public.planned_workout_skips (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid()
               references auth.users (id) on delete cascade,
  plan_id    uuid not null references public.planned_workouts (id) on delete cascade,
  skip_date  date not null,
  constraint planned_workout_skips_one_per_day unique (plan_id, skip_date)
);

alter table public.planned_workouts enable row level security;
alter table public.planned_workout_skips enable row level security;

drop policy if exists "Users manage their own planned workouts" on public.planned_workouts;
create policy "Users manage their own planned workouts"
  on public.planned_workouts for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their own planned workout skips" on public.planned_workout_skips;
create policy "Users manage their own planned workout skips"
  on public.planned_workout_skips for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.planned_workouts p
                where p.id = plan_id and p.user_id = (select auth.uid()))
  );


-- ---------------------------------------------------------------------------
-- Stage 12: challenge pauses. Paused days don't count (the day counter
-- freezes and the end date moves later). end_date = the day it resumed
-- (not paused); null while still paused.
-- ---------------------------------------------------------------------------
create table if not exists public.challenge_pauses (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid()
                  references auth.users (id) on delete cascade,
  challenge_id  uuid not null references public.challenges (id) on delete cascade,
  start_date    date not null,
  end_date      date,
  created_at    timestamptz not null default now(),
  constraint challenge_pauses_dates check (end_date is null or end_date > start_date)
);

alter table public.challenge_pauses enable row level security;

drop policy if exists "Users manage their own challenge pauses" on public.challenge_pauses;
create policy "Users manage their own challenge pauses"
  on public.challenge_pauses for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.challenges c
                where c.id = challenge_id and c.user_id = (select auth.uid()))
  );


-- ---------------------------------------------------------------------------
-- Stage 13: challenge exemptions (one requirement excused on one day; it
-- counts as met for that day).
-- ---------------------------------------------------------------------------
create table if not exists public.challenge_exemptions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid()
                    references auth.users (id) on delete cascade,
  requirement_id  uuid not null references public.challenge_requirements (id) on delete cascade,
  exempt_date     date not null,
  created_at      timestamptz not null default now(),
  constraint challenge_exemptions_one_per_day unique (requirement_id, exempt_date)
);

alter table public.challenge_exemptions enable row level security;

drop policy if exists "Users manage their own challenge exemptions" on public.challenge_exemptions;
create policy "Users manage their own challenge exemptions"
  on public.challenge_exemptions for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.challenge_requirements r
                where r.id = requirement_id and r.user_id = (select auth.uid()))
  );


-- ---------------------------------------------------------------------------
-- Stage 14: end-of-day review (one per user per day; marks the day reviewed)
-- ---------------------------------------------------------------------------
create table if not exists public.day_reviews (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid()
                 references auth.users (id) on delete cascade,
  review_date  date not null,
  reviewed_at  timestamptz not null default now(),
  constraint day_reviews_one_per_day unique (user_id, review_date)
);

alter table public.day_reviews enable row level security;

drop policy if exists "Users manage their own day reviews" on public.day_reviews;
create policy "Users manage their own day reviews"
  on public.day_reviews for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);


-- ---------------------------------------------------------------------------
-- Stage 16: weigh-ins (one per user per day, stored in kg)
-- ---------------------------------------------------------------------------
create table if not exists public.weigh_ins (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid()
                references auth.users (id) on delete cascade,
  weigh_date  date not null,
  weight_kg   numeric(6, 2) not null check (weight_kg between 20 and 400),
  created_at  timestamptz not null default now(),
  constraint weigh_ins_one_per_day unique (user_id, weigh_date)
);

alter table public.weigh_ins enable row level security;

drop policy if exists "Users manage their own weigh-ins" on public.weigh_ins;
create policy "Users manage their own weigh-ins"
  on public.weigh_ins for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);


-- ---------------------------------------------------------------------------
-- Settings phase 1: appearance & theme (mode, colors, saved custom themes),
-- saved with the profile so it follows the account to every device.
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists theme jsonb;

-- Settings phase 2: dashboard & layout (Today sections and order, habit
-- order, density, completed habits, landing page).
alter table public.profiles add column if not exists layout jsonb;

-- Settings phase 3: general preferences (units, week start, workout
-- defaults, pool length, motivation, animations, reduced motion).
alter table public.profiles add column if not exists preferences jsonb;


-- ---------------------------------------------------------------------------
-- Rest days: a day marked as a planned rest day on the workout schedule
-- (one per day). Days with nothing planned and no mark show "Nothing planned".
-- ---------------------------------------------------------------------------
create table if not exists public.rest_days (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid()
                references auth.users (id) on delete cascade,
  rest_date   date not null,
  created_at  timestamptz not null default now(),
  constraint rest_days_one_per_day unique (user_id, rest_date)
);

alter table public.rest_days enable row level security;

drop policy if exists "Users manage their own rest days" on public.rest_days;
create policy "Users manage their own rest days"
  on public.rest_days for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);


-- ---------------------------------------------------------------------------
-- Goal history (Stage 24): when a habit's goal changes, the old goal is kept
-- for the days before the change, so past days are judged by the goal they
-- had at the time. A list of {"until": "YYYY-MM-DD", "target": n,
-- "goal_direction": "at_least" | "at_most"}, oldest first.
-- ---------------------------------------------------------------------------
alter table public.habits
  add column if not exists goal_history jsonb not null default '[]'::jsonb;

-- ---------------------------------------------------------------------------
-- Stage 26: workout start times and the calendar subscription feed.
-- planned_workouts.start_time: when the workout starts ("18:30"); optional
--   (null = any time that day, not sent to the phone calendar).
-- calendar_feeds: one private feed token per user. A phone calendar fetches
--   /api/calendar/<token>.ics without signing in, so the feed is read through
--   calendar_feed(token), which returns only that token's plans (no other
--   access is granted to signed-out visitors). Resetting the token stops the
--   old link working.
-- ---------------------------------------------------------------------------
alter table public.planned_workouts add column if not exists start_time time;

create table if not exists public.calendar_feeds (
  user_id    uuid primary key default auth.uid()
               references auth.users (id) on delete cascade,
  token      uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);

alter table public.calendar_feeds enable row level security;

drop policy if exists "Users manage their own calendar feed" on public.calendar_feeds;
create policy "Users manage their own calendar feed"
  on public.calendar_feeds for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter table public.planned_workouts add column if not exists setting text check (setting in ('indoor','outdoor'));

create or replace function public.calendar_feed(feed_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when f.user_id is null then null else jsonb_build_object(
    'plans', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'activity', p.activity, 'setting', p.setting, 'duration_minutes', p.duration_minutes,
        'note', p.note, 'plan_date', p.plan_date, 'weekdays', p.weekdays,
        'start_date', p.start_date, 'start_time', p.start_time,
        'updated_at', p.updated_at) order by p.created_at)
      from public.planned_workouts p where p.user_id = f.user_id), '[]'::jsonb),
    'skips', coalesce((
      select jsonb_agg(jsonb_build_object('plan_id', s.plan_id, 'skip_date', s.skip_date))
      from public.planned_workout_skips s where s.user_id = f.user_id), '[]'::jsonb)
  ) end
  from (select (select c.user_id from public.calendar_feeds c where c.token = feed_token) as user_id) f;
$$;

revoke all on function public.calendar_feed(uuid) from public;
grant execute on function public.calendar_feed(uuid) to anon, authenticated;

-- Stage 28: dated nutrition targets and food snapshots. Updating a barcode
-- never rewrites nutrition facts in previously logged meals.
create table if not exists public.nutrition_goals (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  effective_date date not null,
  calories integer not null check (calories > 0),
  protein numeric not null check (protein >= 0),
  carbs numeric not null check (carbs >= 0),
  fat numeric not null check (fat >= 0),
  primary key (user_id, effective_date)
);

create table if not exists public.food_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  log_date date not null,
  meal text not null check (meal in ('Breakfast','Lunch','Dinner','Snacks')),
  barcode text check (barcode ~ '^([0-9]{8}|[0-9]{12,14})$'),
  name text not null check (length(trim(name)) > 0),
  serving text not null check (length(trim(serving)) > 0),
  servings numeric not null check (servings > 0),
  calories numeric not null check (calories >= 0),
  protein numeric not null check (protein >= 0),
  carbs numeric not null check (carbs >= 0),
  fat numeric not null check (fat >= 0),
  created_at timestamptz not null default now()
);
create index if not exists food_entries_day on public.food_entries(user_id, log_date);

create table if not exists public.saved_barcodes (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  barcode text not null,
  name text not null,
  serving text not null,
  calories numeric not null,
  protein numeric not null,
  carbs numeric not null,
  fat numeric not null,
  primary key (user_id, barcode)
);

alter table public.nutrition_goals enable row level security;
alter table public.food_entries enable row level security;
alter table public.saved_barcodes enable row level security;
do $$
declare t text;
begin
  foreach t in array array['nutrition_goals','food_entries','saved_barcodes'] loop
    if not exists (select 1 from pg_policies where schemaname='public' and tablename=t and policyname='Own nutrition data') then
      execute format('create policy "Own nutrition data" on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    end if;
    execute format('grant select,insert,update,delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Stage 30: optional label values per serving. Null means unknown.
alter table public.food_entries
  add column if not exists sodium_mg numeric check (sodium_mg >= 0),
  add column if not exists sugars numeric check (sugars >= 0),
  add column if not exists fiber numeric check (fiber >= 0),
  add column if not exists saturated_fat numeric check (saturated_fat >= 0),
  add column if not exists added_sugars numeric check (added_sugars >= 0);
alter table public.saved_barcodes
  add column if not exists sodium_mg numeric check (sodium_mg >= 0),
  add column if not exists sugars numeric check (sugars >= 0),
  add column if not exists fiber numeric check (fiber >= 0),
  add column if not exists saturated_fat numeric check (saturated_fat >= 0),
  add column if not exists added_sugars numeric check (added_sugars >= 0);

create or replace function public.remember_barcode() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.barcode is null then return new; end if;
  if tg_op = 'UPDATE' and
    (old.barcode,old.name,old.serving,old.calories,old.protein,old.carbs,old.fat,
      old.sodium_mg,old.sugars,old.fiber,old.saturated_fat,old.added_sugars)
    is not distinct from
    (new.barcode,new.name,new.serving,new.calories,new.protein,new.carbs,new.fat,
      new.sodium_mg,new.sugars,new.fiber,new.saturated_fat,new.added_sugars)
  then return new; end if;
  insert into public.saved_barcodes(user_id,barcode,name,serving,calories,protein,carbs,fat,
      sodium_mg,sugars,fiber,saturated_fat,added_sugars)
  values (new.user_id,new.barcode,new.name,new.serving,new.calories,new.protein,new.carbs,new.fat,
      new.sodium_mg,new.sugars,new.fiber,new.saturated_fat,new.added_sugars)
  on conflict (user_id,barcode) do update set name=excluded.name, serving=excluded.serving,
    calories=excluded.calories, protein=excluded.protein, carbs=excluded.carbs, fat=excluded.fat,
    sodium_mg=excluded.sodium_mg, sugars=excluded.sugars, fiber=excluded.fiber, saturated_fat=excluded.saturated_fat, added_sugars=excluded.added_sugars;
  return new;
end $$;
create or replace trigger remember_barcode after insert or update on public.food_entries
for each row execute function public.remember_barcode();

-- Saved meals
begin;
create table if not exists public.saved_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  meal text not null check (meal in ('Breakfast','Lunch','Dinner','Snacks')),
  items jsonb not null check (jsonb_typeof(items)='array' and jsonb_array_length(items)>0),
  pinned boolean not null default false,
  last_used timestamptz not null default now()
);
alter table public.saved_meals enable row level security;
revoke all on public.saved_meals from anon;
grant select,insert,update,delete on public.saved_meals to authenticated;
create index if not exists saved_meals_owner on public.saved_meals(user_id,last_used desc);
do $$ begin
  if not exists (select from pg_policies where schemaname='public' and tablename='saved_meals' and policyname='Own saved meals') then
    create policy "Own saved meals" on public.saved_meals for all to authenticated
      using (auth.uid()=user_id) with check (auth.uid()=user_id);
  end if;
end $$;
commit;

-- Recipe definitions and immutable ingredient snapshots on individual log entries.
alter table public.saved_meals add column if not exists recipe jsonb;
alter table public.food_entries add column if not exists ingredients jsonb;

-- Optional calorie schedule for each effective-dated nutrition goal.
alter table public.nutrition_goals add column if not exists weekly_plan jsonb;
