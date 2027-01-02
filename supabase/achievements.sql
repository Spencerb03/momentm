begin;
create table if not exists public.award_history (
  user_id uuid not null references auth.users(id) on delete cascade,
  award_id text not null,
  edition text not null,
  earned_on date not null,
  active boolean not null default true,
  seen boolean not null default false,
  primary key(user_id,award_id,edition)
);
create table if not exists public.award_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  summary_pending boolean not null default true
);
alter table public.award_history enable row level security;
alter table public.award_accounts enable row level security;
revoke all on public.award_history,public.award_accounts from public,anon,authenticated;

-- The caller cannot provide totals, awards or another account's ID.
create or replace function public.momentm_awards(zone_name text, mark_seen boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid(); d date; initial boolean; pending boolean;
  results jsonb; metrics jsonb;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if not exists(select from pg_catalog.pg_timezone_names where name=zone_name) then raise exception 'Invalid timezone'; end if;
  perform pg_advisory_xact_lock(hashtext('awards:'||uid::text));
  d:=(now() at time zone zone_name)::date;
  insert into public.award_accounts(user_id) values(uid) on conflict do nothing;
  initial:=found;
  select summary_pending into pending from public.award_accounts where user_id=uid;

  with sessions as materialized (
    select activity,workout_date day_key,duration_minutes mins
    from public.workouts where user_id=uid and workout_date<=d
  ), series as (
    select day_key,k, sum(amount) over(partition by k order by day_key) total
    from sessions cross join lateral (values
      (1,1),(2,mins),(case activity when 'walk' then 3 when 'run' then 4 when 'swim' then 5 when 'cycle' then 6 when 'strength' then 7 end,1)
    ) as m(k,amount)
  ), limits as (
    select k,tier,case when k=1 then count_goal when k=2 then count_goal*60 else activity_goal end target
    from generate_series(1,7) k cross join (values
      ('bronze',25,10),('silver',100,50),('gold',500,250),('platinum',1000,500)
    ) as t(tier,count_goal,activity_goal)
  ), weeks as (
    select day_key-(extract(isodow from day_key)::int-1) monday,count(distinct activity) kinds from sessions group by 1
  ), months as (
    select date_trunc('month',day_key)::date first_day,count(distinct activity) kinds from sessions group by 1
  ), awards(id,edition,earned) as (
    select 'm13_4','once',min(start_date) from public.challenges where user_id=uid and start_date<=d
    union all select 'm13_12','once',min(log_date) from public.food_entries where user_id=uid and log_date<=d
    union all select 'm13_6','once',min(day_key) from sessions
    union all select 'm13_'||(k+4),'once',min(day_key) from series where k between 3 and 7 group by k
    union all select 'm15_'||k||'_'||tier,'once',min(day_key) from limits join series using(k) where total>=target group by k,tier
    union all select 'm21_3',monday::text,monday+6 from weeks where kinds>=3 and monday+6<d
    union all select 'm21_6',first_day::text,(first_day+interval '1 month')::date-1 from months where kinds>=4 and first_day+interval '1 month'<=d
    union all select 'm15_month','once',min((first_day+interval '1 month')::date-1) from months where kinds=5 and first_day+interval '1 month'<=d
  )
  select coalesce((select jsonb_agg(jsonb_build_object('id',id,'edition',edition,'earned',earned)) from awards where earned is not null),'[]'),
    jsonb_build_object('series',coalesce((select jsonb_object_agg(k,total) from (select k,max(total) total from series group by k) q),'{}'),
      'week',coalesce((select kinds from weeks where monday=d-(extract(isodow from d)::int-1)),0),
      'month',coalesce((select kinds from months where first_day=date_trunc('month',d)::date),0))
    into results,metrics;

  -- Retain a seen marker when an edit invalidates an award. Requalifying is silent.
  update public.award_history h set active=false,seen=true where user_id=uid and active
    and not exists(select from jsonb_array_elements(results) r where r->>'id'=h.award_id and r->>'edition'=h.edition);
  insert into public.award_history as h(user_id,award_id,edition,earned_on,seen)
    select uid,r->>'id',r->>'edition',(r->>'earned')::date,initial or mark_seen from jsonb_array_elements(results) r
    on conflict(user_id,award_id,edition) do update set active=true,earned_on=excluded.earned_on,seen=h.seen or excluded.seen
    where not h.active or h.earned_on<>excluded.earned_on or (excluded.seen and not h.seen);
  if pending and (mark_seen or results='[]'::jsonb) then
    update public.award_accounts set summary_pending=false where user_id=uid;
  end if;
  return jsonb_build_object('metrics',metrics,'summary',pending and results<>'[]'::jsonb,
    'history',coalesce((select jsonb_agg(jsonb_build_object('id',award_id,'date',earned_on,'seen',seen) order by earned_on desc,award_id)
      from public.award_history where user_id=uid and active),'[]'));
end $$;
revoke all on function public.momentm_awards(text,boolean) from public,anon;
grant execute on function public.momentm_awards(text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
