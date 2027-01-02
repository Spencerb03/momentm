begin;
create table if not exists public.exercise_library (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_key text not null check(length(exercise_key) between 1 and 150),
  favorite boolean not null default false,
  note text not null default '' check(length(note)<=500),
  custom_name text check(length(trim(custom_name)) between 1 and 60),
  muscle text,
  equipment text,
  tracking text check(tracking in ('Weight and reps','Two dumbbells','Bodyweight','Timed hold')),
  primary key(user_id,exercise_key),
  check(custom_name is null or (muscle is not null and equipment is not null and tracking is not null))
);
alter table public.exercise_library enable row level security;
drop policy if exists "Personal exercise library" on public.exercise_library;
create policy "Personal exercise library" on public.exercise_library for all to authenticated
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
revoke all on public.exercise_library from public,anon;
grant select,insert,update,delete on public.exercise_library to authenticated;
notify pgrst,'reload schema';
commit;
