begin;
-- Completed set groups only. Never interpret free-form plans or notes as completed sets.
alter table public.workouts add column if not exists completed_sets jsonb not null default '[]'
  check(jsonb_typeof(completed_sets)='array');
create table if not exists public.workout_bests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  achieved date not null,
  event text not null check(length(event) between 1 and 120),
  value numeric not null check(value>0 and value<1000000000),
  unit text not null check(unit in ('s','lb','kg','reps','sets'))
);
alter table public.workout_bests enable row level security;
drop policy if exists "Own workout bests" on public.workout_bests;
create policy "Own workout bests" on public.workout_bests for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
grant select,insert,delete on public.workout_bests to authenticated;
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
returns jsonb language plpgsql security definer set search_path='' set jit=off as $$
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

  -- Preserve old targets and challenge links. A weekly goal is due on Sunday
  -- and cannot break a daily streak. Unscheduled days have no daily row.
  with sessions as materialized (
    select id,completed_sets,distance,distance_unit,activity,workout_date day_key,duration_minutes mins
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
  ), account as (
    select (u.created_at at time zone zone_name)::date joined,p.preferences->'water' water
    from auth.users u left join public.profiles p on p.user_id=u.id where u.id=uid
  ), activity(day_key) as (
    select day_key from sessions
    union select log_date from public.habit_logs where user_id=uid
    union select log_date from public.food_entries where user_id=uid
    union select weigh_date from public.weigh_ins where user_id=uid
    union select entry_date from public.journal_entries where user_id=uid and (trim(body)<>'' or mood is not null)
    union select review_date from public.day_reviews where user_id=uid
    union select check_date from public.challenge_checks where user_id=uid
  ), challenge_days as materialized (
    select c.id, c.start_date+i dt
    from public.challenges c cross join lateral generate_series(0,least(d,c.ended_on)-c.start_date) i
    where c.user_id=uid and i<c.length_days+coalesce((select sum(p.end_date-p.start_date) from public.challenge_pauses p
      where p.challenge_id=c.id and p.end_date<=c.start_date+i),0)
    and not exists(select from public.challenge_pauses p where p.challenge_id=c.id and p.start_date<=c.start_date+i and (p.end_date is null or p.end_date>c.start_date+i))
    and not exists(select from public.challenge_cheat_days x where x.challenge_id=c.id and x.day_date=c.start_date+i)
  ), req as materialized (
    select cd.dt,r.id,r.challenge_id,coalesce(old->>'label',r.label) label,
      case when old is null then r.habit_id else (old->>'habit_id')::uuid end hid,
      case when old is null then r.target else (old->>'target')::numeric end target,
      case when old is null then r.workout_rule else nullif(old->'workout_rule','null') end rule,
      case when old is null then r.rule_version else 0 end version_no
    from challenge_days cd join public.challenge_requirements r on r.challenge_id=cd.id
    left join lateral (select x old from jsonb_array_elements(r.previous_rules) x where cd.dt::text<x->>'until' order by x->>'until' limit 1) hist on true
    where r.user_id=uid and not exists(select from public.challenge_exemptions e where e.requirement_id=r.id and e.exempt_date=cd.dt)
  ), habit_days as materialized (
    select h.id,h.name,h.category,h.frequency,h.tracking_type,dt,
      coalesce(g->>'goal_direction',h.goal_direction)='at_most' limited,
      coalesce((g->>'target')::numeric,h.target) own_goal,r.target override_goal,
      case when h.workout_activities is null then l.value else nullif(momentm_push.credit(h,dt,dt),0) end amount,
      l.id is not null logged
    from public.habits h
    cross join lateral (select (h.created_at at time zone zone_name)::date+i dt from generate_series(0,
      least(d,(h.archived_at at time zone zone_name)::date-1)-(h.created_at at time zone zone_name)::date) i
      union select log_date from public.habit_logs where habit_id=h.id and user_id=uid and log_date<=d
      union select dt from req where hid=h.id) dates
    left join public.habit_logs l on l.user_id=uid and l.habit_id=h.id and l.log_date=dt
    left join lateral (select x g from jsonb_array_elements(h.goal_history) x where dt::text<=x->>'until' order by x->>'until' limit 1) hist on true
    left join lateral (select target from req where hid=h.id and req.dt=dates.dt and target is not null order by id limit 1) r on true
    where h.user_id=uid
  ), habits as materialized (
    select hd.*, (amount is not null or logged) and
      case when limited then coalesce(amount,0)<=coalesce(override_goal,own_goal)
      else amount>=coalesce(override_goal,own_goal) end met
    from habit_days hd
  ), checks as materialized (
    select r.dt,r.label,r.hid,coalesce(r.rule->>'frequency'='weekly',false) weekly,
      case when r.hid is not null then h.met
      else momentm_push.workout_goal_met(uid,r.challenge_id,r.dt,r.rule,r.label,r.version_no)
        or (r.rule is null and exists(select from public.challenge_checks cc where cc.user_id=uid and cc.requirement_id=r.id and cc.check_date=r.dt)) end met
    from req r left join habits h on h.id=r.hid and h.dt=r.dt
  ), week_totals as (
    select *,sum(amount) over(partition by id,date_trunc('week',dt) order by dt) total
    from habits where frequency='weekly'
  ), habit_completions as (
    select dt,name,category from habits where frequency='daily' and met
    union all select dt,name,category from week_totals
    where (limited and total<=own_goal and extract(isodow from dt)=7 and dt<d)
       or (not limited and amount>0 and (tracking_type='checkbox' or (total>=own_goal and total-amount<own_goal)))
  ), weekly as (
    select dt,met from checks where weekly and extract(isodow from dt)=7
    union all select dt,case when limited then total<=own_goal else total>=own_goal end
    from week_totals where extract(isodow from dt)=7
  ), completed as (
    select * from habit_completions
    union all select dt,label,'' from checks where met and not weekly
  ), daily as (
    select dt,met from habits where frequency='daily'
    union all select dt,met from checks where not weekly
  ), days as materialized (
    select dt,case when bool_or(met is null) then 'unknown' when bool_and(met) then 'perfect'
      when bool_or(met) then 'partial' when dt=d then 'pending' else 'missed' end state
    from daily group by dt
  ), runs as (
    -- Today's unfinished goals only break the streak after local midnight.
    select *,count(*) filter(where state in ('missed','partial') and dt<d) over(order by dt) grp from days
  ), periods as (
    select dt,state='perfect' ok from days where state<>'unknown'
    union all select dt,coalesce(met,false) from weekly
  ), events(k,dt) as (
    select 1,dt from days where state='perfect'
    union all select 3,date_trunc('week',dt)::date+6 from periods group by date_trunc('week',dt)
      having bool_and(ok) and date_trunc('week',dt)::date+6<d
    union all select 4,(date_trunc('month',dt)+interval '1 month')::date-1 from periods group by date_trunc('month',dt)
      having bool_and(ok) and date_trunc('month',dt)+interval '1 month'<=d
    union all select 5,dt from habit_completions
    union all select 6,day_key from activity where day_key<=d
    union all select 7,(joined+make_interval(years=>n))::date from account cross join generate_series(1,100) n where joined+make_interval(years=>n)<=d
  ), scores as materialized (
    select k,dt,count(*) over(partition by k order by dt) val from events
    union all select 2,dt,count(*) over(partition by grp order by dt) from runs where state='perfect'
  ), milestones as (
    select k,tier,goals[i] target from (values (1,array[25,100,365,1000]),(2,array[7,14,30,75]),(3,array[5,10,50,100]),
      (4,array[1,6,12,36]),(5,array[100,1000,5000,10000]),(6,array[30,100,365,1000]),(7,array[1,2,3,5])) t(k,goals)
      cross join (values(1,'bronze'),(2,'silver'),(3,'gold'),(4,'platinum')) tiers(i,tier)
  ), water_rows as (
    select dt,case when h.id::text=water->>'habitId' and water->>'separate'='true'
      then coalesce(amount>=own_goal,false) else met end hit,
      amount*case
        when lower(trim(b.unit)) in ('oz','fl oz','fl. oz.','ounce','ounces') then 29.5735295625
        when lower(trim(b.unit)) in ('cup','cups') then 236.5882365
        when lower(trim(b.unit)) in ('gal','gallon','gallons') then 3785.411784
        when lower(trim(b.unit)) in ('ml','milliliter','milliliters') then 1
        when lower(trim(b.unit)) in ('l','liter','liters','litre','litres') then 1000 end ml,
      case when h.id::text=water->>'habitId' then 1 else 2 end priority
    from habits h join public.habits b on b.id=h.id cross join account
    where (h.category='hydration' or h.id::text=water->>'habitId') and h.frequency='daily' and not limited
    union all select dt,met,null,3 from checks where hid is null and not weekly and label ~* '\m(water|hydration)\M'
  ), hydration as (
    select dt,bool_or(hit) hit,sum(ml) ml from (
      select *,min(priority) over(partition by dt) preferred from water_rows
    ) w where priority=preferred group by dt
  ), food_days as (
    select log_date dt,count(distinct meal) slots,sum(servings*calories) kcal,
      sum(servings*protein) protein_g,sum(servings*carbs) carbs_g,sum(servings*fat) fat_g
    from public.food_entries where user_id=uid and log_date<=d group by log_date
  ), budgets as (
    -- Match calorieSchedule's Sunday-first allocation of leftover calories.
    select f.*,g.protein,g.carbs,g.fat,g.calories+case
      when bonus_day then bonus
      when weekly_plan->>'mode'='average' then
        -floor(bonus*(7-regular)/nullif(regular,0))-(idx<mod(bonus*(7-regular),nullif(regular,0)))::int
      else 0 end budget
    from food_days f left join lateral (
      select * from public.nutrition_goals where user_id=uid and effective_date<=dt order by effective_date desc limit 1
    ) g on true
    cross join lateral (
      select coalesce((weekly_plan->>'bonus')::numeric,0) bonus, bool_or(special and n=wd) bonus_day,
        count(*) filter(where not special) regular,count(*) filter(where not special and n<wd) idx
      from (select n,extract(dow from dt) wd,coalesce(weekly_plan->'days' @> to_jsonb(n),false) special
        from generate_series(0,6) n) weekdays
    ) allocation
  ), nutrition as materialized (
    select dt,slots,round(kcal,1)<=budget cal_ok,round(protein_g,1)>=protein protein_ok,
      round(carbs_g,1)<=carbs carbs_ok,round(fat_g,1)<=fat fat_ok from budgets
  ), diary as (
    select dt,dt-row_number() over(order by dt)::int island from nutrition where slots>=2
  ), nutrition_scores(k,dt,val) as (
    select 1,dt,count(*) over(order by dt) from nutrition where protein_ok
    union all select 2,dt,count(*) over(order by dt) from hydration where hit
    union all select 3,dt,count(*) over(order by dt) from nutrition where cal_ok and protein_ok and carbs_ok and fat_ok
    union all select 4,dt,sum(slots) over(order by dt) from nutrition
    union all select 5,dt,row_number() over(partition by island order by dt) from diary
  ), nutrition_limits as (
    select k,tier,goals[i] target from (values
      (1,array[25,100,365,1000]),(2,array[25,100,365,1000]),(3,array[10,50,100,365]),
      (4,array[100,500,1000,5000]),(5,array[7,30,100,365])) t(k,goals)
      cross join (values(1,'bronze'),(2,'silver'),(3,'gold'),(4,'platinum')) tiers(i,tier)
  ), phase3(id,earned) as (
    select 'm13_1',min(dt) from events where k=5
    union all select 'm13_2',min(dt) from days where state='perfect'
    union all select 'm13_14',min(dt) from hydration where hit
    union all select 'm13_18',min(dt) from completed where category='reading' or name ~* '\m(read|reading)\M'
    union all select 'm13_19',min(weigh_date) from public.weigh_ins where user_id=uid and weigh_date<=d
    union all select 'm13_20',min(dt) from completed where name ~* '\m(no alcohol|alcohol[- ]free|sober|avoid alcohol|no drinking)\M'
    union all select 'm14_'||k||'_'||tier,min(dt) from milestones join scores using(k) where val>=target group by k,tier
  ), planned as (
    select dt,p.activity,count(*) needed
    from public.planned_workouts p
    cross join lateral (select p.plan_date dt where p.plan_date<=d
      union all select p.start_date+i from generate_series(0,case when p.plan_date is null then d-p.start_date else -1 end) i
      where (extract(isodow from p.start_date+i)::int-1)=any(p.weekdays)
        and not exists(select from public.planned_workout_skips x where x.plan_id=p.id and x.skip_date=p.start_date+i)) dates
    where p.user_id=uid and not exists(select from public.rest_days r where r.user_id=uid and r.rest_date=dt)
    group by dt,p.activity
  ), schedule_days as (
    select dt,bool_and(coalesce(done,0)>=needed) met from planned p
    left join (select day_key,activity,count(*) done from sessions group by day_key,activity) w
      on w.day_key=p.dt and w.activity=p.activity group by dt
  ), schedule_weeks as (
    select date_trunc('week',dt)::date+6 ending,bool_and(met) ok
    from schedule_days group by 1 having date_trunc('week',dt)::date+6<d
  ), streaks as (
    select *,count(*) filter(where not ok) over(order by ending) grp from schedule_weeks
  ), goals as (
    select ending,count(*) over(order by ending) total,count(*) over(partition by grp order by ending) streak
    from streaks where ok
  ), lifts as (
    select id,day_key,lower(trim(s.name)) exercise,s.sets*s.reps::numeric reps,
      s.sets*s.reps::numeric*s.weight/(case when s.unit='kg' then 0.45359237 else 1 end) lbs
    from sessions cross join lateral jsonb_to_recordset(completed_sets) s(name text,sets int,reps int,weight numeric,unit text)
    where activity='strength' and trim(s.name)<>'' and s.sets>0
  ), distances as (
    select day_key,mins,case activity when 'walk' then 1 when 'run' then 2 when 'swim' then 3 when 'cycle' then 4 end k,
      distance*case distance_unit when 'mi' then 1609.344 when 'km' then 1000 when 'yd' then 0.9144 when 'm' then 1 end meters
    from sessions
  ), performances(k,dt,val) as (
    select k,day_key,sum(meters) over(partition by k order by day_key)/case when k=3 then .9144 else 1609.344 end from distances where meters>0 and k is not null
    union all select k+7,day_key,meters/case when k=3 then .9144 when k=2 then 1000 else 1609.344 end from distances where meters>0 and k is not null
    union all select 5,day_key,sum(lbs) over(order by day_key) from lifts
    union all select 6,day_key,sum(reps) over(order by day_key) from lifts
    union all select 7,dt,count(*) over(order by dt) from (select min(day_key) dt from lifts group by exercise) firsts
    union all select 12,day_key,sum(lbs) from lifts group by id,day_key
    union all select 13,day_key,mins from distances
    union all select 14,ending,total from goals
    union all select 15,ending,streak from goals
  ), targets as (
    select k,tier,goals[i] target from (values
      (1,array[25,250,1000,2500]),(2,array[25,100,500,1000]),(3,array[10000,100000,500000,1000000]),
      (4,array[50,500,2500,5000]),(5,array[100000,500000,2500000,10000000]),(6,array[1000,10000,50000,100000]),
      (7,array[10,25,50,100]),(8,array[5,10,15,26.2]),(9,array[5,10,21.0975,42.195]),(10,array[1000,2500,5000,10000]),
      (11,array[10,25,50,100]),(12,array[5000,15000,25000,50000]),(13,array[30,60,90,120]),
      (14,array[4,12,52,104]),(15,array[2,4,12,26])) t(k,goals)
      cross join (values(1,'bronze'),(2,'silver'),(3,'gold'),(4,'platinum')) tiers(i,tier)
  ), awards(id,edition,earned) as (
    select 'm17_'||k||'_'||tier,'once',min(dt) from nutrition_scores join nutrition_limits using(k)
      where val>=target group by k,tier
    union all
    select (case when k>=14 then 'm15_'||(k-6) else 'm16_'||k end)||'_'||tier,'once',min(dt)
      from performances join targets using(k) where val>=target group by k,tier
    union all select 'm21_2',ending::text,ending from schedule_weeks where ok
    union all select 'm21_5',date_trunc('month',dt)::date::text,(date_trunc('month',dt)+interval '1 month')::date-1
      from schedule_days group by date_trunc('month',dt) having bool_and(met) and date_trunc('month',dt)+interval '1 month'<=d
    union all select id,'once',earned from phase3 union all select 'm13_4','once',min(start_date) from public.challenges where user_id=uid and start_date<=d
    union all select 'm13_12','once',min(log_date) from public.food_entries where user_id=uid and log_date<=d
    union all select 'm13_6','once',min(day_key) from sessions
    union all select 'm13_'||(k+4),'once',min(day_key) from series where k between 3 and 7 group by k
    union all select 'm15_'||k||'_'||tier,'once',min(day_key) from limits join series using(k) where total>=target group by k,tier
    union all select 'm21_3',monday::text,monday+6 from weeks where kinds>=3 and monday+6<d
    union all select 'm21_6',first_day::text,(first_day+interval '1 month')::date-1 from months where kinds>=4 and first_day+interval '1 month'<=d
    union all select 'm15_month','once',min((first_day+interval '1 month')::date-1) from months where kinds=5 and first_day+interval '1 month'<=d
  )
  select coalesce((select jsonb_agg(jsonb_build_object('id',id,'edition',edition,'earned',earned)) from awards where earned is not null),'[]'),
    jsonb_build_object(
      'nutrition',coalesce((select jsonb_object_agg(k,val) from (select k,max(val) val from nutrition_scores group by k) best),'{}'),
      'foodGoals',coalesce((select jsonb_object_agg(dt,jsonb_build_array(cal_ok,protein_ok,carbs_ok,fat_ok)) from nutrition where cal_ok is not null),'{}'),
      'water',coalesce((select jsonb_object_agg(dt,jsonb_build_array(hit,round(ml,4))) from hydration),'{}'),
      'performance',coalesce((select jsonb_object_agg(k,val) from (select k,max(val) val from performances group by k) best),'{}'),
      'schedule',coalesce((select jsonb_object_agg(ending,ok) from schedule_weeks),'{}'),
      'consistency',coalesce((select jsonb_object_agg(k,val) from (select k,max(val) val from scores group by k) best),'{}'),
      'current',(select count(*) from runs where state='perfect' and grp=(select max(grp) from runs)),
      'joined',(select joined from account),
      'calendar',coalesce((select jsonb_object_agg(dt,state) from days),'{}'),
      'series',coalesce((select jsonb_object_agg(k,total) from (select k,max(total) total from series group by k) q),'{}'),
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
