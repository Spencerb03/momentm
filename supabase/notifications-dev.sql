-- MOMENTM Dev only. Requires push-dev, workout-reminders-dev and habit-reminders-dev.
begin;
do $$ begin
 if to_regprocedure('momentm_push.workout_schedule(timestamptz)') is null or
 position('nnyjgksukpklobtmcqwt.supabase.co' in pg_get_functiondef('momentm_push.tick()'::regprocedure))=0 or
 not exists(select from cron.job where jobname='momentm-workout-reminders') then
 raise exception 'Missing Dev reminder infrastructure'; end if;
end $$;
create table if not exists momentm_push.inbox(
 id uuid primary key default gen_random_uuid(),owner uuid not null references auth.users on delete cascade,
 slot text not null, category text not null,title text not null,body text not null,path text not null,
 detail text, actionable boolean default true,priority boolean default false,
 created timestamptz default now(),due timestamptz default now(),sent timestamptz,seen boolean default false,
 hidden boolean default false, legacy uuid, bundle uuid, unique(owner,slot)
);
create index if not exists inbox_due on momentm_push.inbox(due) where sent is null;
create index if not exists inbox_user on momentm_push.inbox(owner,sent);
alter table momentm_push.inbox enable row level security;
revoke all on momentm_push.inbox from public,anon,authenticated;

create or replace function momentm_push.milestone(n int) returns boolean language sql immutable set search_path='' as $$
 select n in (1,7,14,30,50,75,100,150,200,250,365,500) or (n>500 and n%250=0)
$$;

create or replace function momentm_push.daily(u uuid,d date)
returns jsonb language sql stable set search_path='' as $$
with challenge as (
 select c.*,d-c.start_date+1-coalesce((select sum(end_date-start_date) from public.challenge_pauses where challenge_id=c.id and end_date<=d),0) daynum
 from public.challenges c where c.user_id=u and c.start_date<=d and c.status='active'
 and not exists(select from public.challenge_pauses where challenge_id=c.id and start_date<=d and (end_date is null or end_date>d))
 and not exists(select from public.challenge_cheat_days where challenge_id=c.id and day_date=d and c.mode='flexible')
), req as (
 select r.*,c.daynum from challenge c join public.challenge_requirements r on c.id=r.challenge_id
 where r.user_id=u and c.daynum<=c.length_days and not exists(select from public.challenge_exemptions where requirement_id=r.id and exempt_date=d)
), habits as (
 select h.id,h.target,h.name,h.tracking_type,h.unit,h.goal_direction,h.frequency,
 momentm_push.credit(h,case when h.frequency='weekly' then d-(extract(dow from d)::int+7-case when p.preferences->>'week_start'='0' then 0 else 1 end)%7 else d end,d) amount,
 case when h.frequency='daily' and h.tracking_type='numeric' then (select r.target from req r where r.habit_id=h.id and r.target is not null order by sort_order limit 1) end override_goal,
 (h.id::text=p.preferences#>>'{water,habitId}' or
 (nullif(p.preferences#>>'{water,habitId}','') is null and h.category='hydration' and lower(h.name) like '%water%' and h.frequency='daily' and h.tracking_type='numeric' and h.goal_direction='at_least' and
 (select count(*) from public.habits wh where wh.user_id=u and wh.category='hydration' and wh.archived_at is null and lower(wh.name) like '%water%')=1)) water
 from public.habits h join public.profiles p on p.user_id=h.user_id where h.user_id=u and h.archived_at is null and (h.created_at at time zone coalesce(nullif(p.preferences#>>'{notifications,zone}',''),'UTC'))::date<=d
), remaining as (
 select r.* from req r left join habits h on h.id=r.habit_id where
 case when h.id is null then not exists(select from public.challenge_checks where requirement_id=r.id and check_date=d)
 when h.goal_direction='at_most' then h.amount>coalesce(r.target,h.target)
 else h.amount<coalesce(r.target,h.target) end
), plans as (
 select p.*,row_number() over(partition by activity order by start_time,created_at,id) seq
 from public.planned_workouts p where user_id=u and (plan_date=d or (start_date<=d and extract(isodow from d)::int-1=any(weekdays)))
 and not exists(select from public.planned_workout_skips where plan_id=p.id and skip_date=d)
), todo as (
 select * from plans p where seq>(select count(*) from public.workouts w where w.user_id=u and w.workout_date=d and w.activity=p.activity)
)
select jsonb_build_object(
 'habits',(select count(*) from habits where goal_direction='at_least' and amount<coalesce(override_goal,target)),
 'workouts',(select count(*) from todo),
 'plan',(select string_agg(initcap(activity)||coalesce(' '||to_char(d+start_time,'FMHH12:MI AM'),''),', ' order by start_time) from todo),
 'requirements',(select count(*) from req),'remaining',(select count(*) from remaining),
 'tasks',(select string_agg(label,', ' order by sort_order) from remaining),
 'day',(select max(daynum) from req),'challenge',(select max(challenge_id::text) from req),
 'water',(select jsonb_build_object('amount',amount,'goal',case when (select preferences#>>'{water,separate}' from public.profiles where user_id=u)='true' then target else coalesce(override_goal,target) end,'unit',unit,'id',id,
 'last',(select updated_at from public.habit_logs where habit_id=h.id and log_date=d and user_id=u)) from habits h where water),
 'meals',coalesce((select jsonb_agg(distinct meal) from public.food_entries where user_id=u and log_date=d),'[]'),
 'weight',exists(select from public.weigh_ins where user_id=u and weigh_date=d),
 'review',exists(select from public.day_reviews where user_id=u and review_date=d))
$$;

create or replace function momentm_push.week_stats(u uuid,d date)
returns jsonb language sql stable set search_path='' as $$
with totals as (
 select round(100*avg((momentm_push.credit(h,d-i,d-i)>=h.target)::int)) pct
 from public.habits h cross join generate_series(0,6) i
 where h.user_id=u and h.frequency='daily' and h.goal_direction='at_least' and h.archived_at is null and h.created_at::date<=d-i
), calories as (select log_date,sum(calories*servings) cal from public.food_entries where user_id=u and log_date between d-6 and d group by log_date),
weights as (select array_agg(weight_kg order by weigh_date) w from public.weigh_ins where user_id=u and weigh_date between d-6 and d)
select jsonb_build_object('pct',(select pct from totals),'workouts',(select count(*) from public.workouts where user_id=u and workout_date between d-6 and d),
 'minutes',(select coalesce(sum(duration_minutes),0) from public.workouts where user_id=u and workout_date between d-6 and d),
 'cal',(select round(avg(cal)) from calories),
 'water',(select round(avg(l.value),1)||' '||max(h.unit) from public.habit_logs l join public.habits h on l.habit_id=h.id join public.profiles p on p.user_id=u where l.user_id=u and h.id::text=p.preferences#>>'{water,habitId}' and log_date between d-6 and d),
 'weight',(select case when cardinality(w)>1 then round((w[cardinality(w)]-w[1])*case when p.preferences->>'weight_unit'='lb' then 2.20462 else 1 end,1)||case when p.preferences->>'weight_unit'='lb' then ' lb' else ' kg' end end from weights,public.profiles p where p.user_id=u),
 'challenge',(select count(*) from generate_series(0,6) i cross join lateral (select momentm_push.daily(u,d-i) v) s where (v->>'requirements')::int>0 and (v->>'remaining')::int=0))
$$;

create or replace function momentm_push.badge(u uuid) returns int language plpgsql stable set search_path='' as $$
declare a jsonb;s jsonb;
begin
 select preferences->'notifications' into a from public.profiles where user_id=u;
 if a->>'badge'='Off' then return 0; end if;
 if a->>'badge' in ('Incomplete habits','Outstanding tasks') then
 s:=momentm_push.daily(u,(now() at time zone coalesce(nullif(a->>'zone',''),'UTC'))::date);
 return (s->>'habits')::int+case when a->>'badge'='Outstanding tasks' then (s->>'remaining')::int+(s->>'workouts')::int+(not (s->>'review')::boolean)::int else 0 end;
 end if;
 return (select count(*) from momentm_push.inbox where owner=u and sent>now()-interval '30 days' and not hidden and not seen);
end $$;

create or replace function public.momentm_inbox(cmd text,item text default '',delay integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();sample text;
begin
 if u is null then raise exception 'Sign in'; end if;
 if cmd='test' then
 select a into sample from (values('morning','Your plan is ready for today.'),('water','Time for a water break.'),('meals','Remember to log lunch.'),('challenge','One challenge task remaining.'),('review','Your day is ready for review.'),('weight','Your weigh-in is still open.'),('milestones','Seven days in a row!'),('weekly','Your weekly progress is ready.'),('workouts','Your run starts in 15 minutes.'),('habits','Two habits left today.')) s(k,a) where k=item;
 perform pg_advisory_xact_lock(hashtext(u::text));
 if sample is null or not exists(select from momentm_push.devices where owner=u) or exists(select from momentm_push.inbox where owner=u and slot like 'test:%' and created>now()-interval '1 minute') then raise exception 'Test unavailable'; end if;
 insert into momentm_push.inbox(owner,slot,category,title,body,path,priority,actionable)
 values(u,'test:'||gen_random_uuid(),item,'Test · '||initcap(item),sample,case item when 'review' then '/today?review=1' when 'challenge' then '/challenge' when 'workouts' then '/workouts' when 'meals' then '/nutrition' when 'weekly' then '/progress' when 'milestones' then '/progress' when 'weight' then '/progress?weight=1' else '/today' end,true,false);
 elsif cmd='snooze' and delay in (5,10,15,30,60) then
 insert into momentm_push.inbox(owner,slot,category,title,body,path,priority,due)
 select u,'snooze:'||id,category,title,body,path,true,now()+delay*interval '1 minute' from momentm_push.inbox where owner=u and id=item::uuid and sent is not null and actionable and not hidden
 on conflict(owner,slot) do update set due=excluded.due where momentm_push.inbox.sent is null;
 if not found then raise exception 'Already snoozed'; end if;
 update momentm_push.inbox set seen=true where owner=u and id=item::uuid;
 elsif cmd in ('read','read_one','unread','delete','delete_one') then
 update momentm_push.inbox set seen=(cmd<>'unread'),hidden=(cmd in ('delete','delete_one'))
 where owner=u and id=item::uuid and sent is not null and not hidden;
 elsif cmd in ('all','clear') then
 update momentm_push.inbox set seen=true,hidden=hidden or cmd='clear' where owner=u and sent is not null;
 end if;
 return jsonb_build_object('badge',momentm_push.badge(u),'entries',coalesce((select jsonb_agg(jsonb_build_object('id',id,'category',category,'title',title,'body',body,'detail',detail,'path',path,'sent',sent,'seen',seen,'actionable',actionable) order by sent desc) from momentm_push.inbox where owner=u and not hidden and sent>now()-interval '30 days'),'[]'));
end $$;
revoke all on function public.momentm_inbox(text,text,int) from public,anon;
grant execute on function public.momentm_inbox(text,text,int) to authenticated;

create or replace function momentm_push.streaks(u uuid,d date,water_id text)
returns table(kind int,label text,series text,n int,met boolean,first_day boolean)
language sql stable set search_path='' as $$
with days as (
 select 1 k,'Workout' title,'workouts' key,workout_date dt from public.workouts where user_id=u and workout_date<=d
 union
 select 3,'Nutrition','meals',log_date from public.food_entries where user_id=u and log_date<=d group by log_date having count(distinct meal)>=2
 union
 select case when h.id::text=water_id then 4 else 0 end,h.name,h.id::text,x.dt
 from public.habits h cross join lateral (
 select log_date dt from public.habit_logs l where l.habit_id=h.id and l.user_id=u and log_date<=d
 union select workout_date from public.workouts w where w.user_id=u and h.workout_activities is not null and workout_date<=d
 ) x where h.user_id=u and h.archived_at is null and h.goal_direction='at_least' and h.frequency='daily'
 and momentm_push.credit(h,x.dt,x.dt)>=coalesce((select (v->>'target')::numeric from jsonb_array_elements(h.goal_history) v where v->>'until'>=x.dt::text order by v->>'until' limit 1),h.target)
), ranked as (
 select *,max(dt) over(partition by key) last_day,row_number() over(partition by key order by dt desc) rn from days
)
select k,title,key,count(*) filter(where last_day-dt=rn-1)::int,last_day=d,count(*)=1 from ranked where last_day>=d-1 group by k,title,key,last_day
$$;

create or replace function momentm_push.add_notice(u uuid,a jsonb,d date,k text,slot_key text,heading text,msg text,destination text,
 urgent boolean default false,actionable boolean default true,details text default null)
returns void language plpgsql set search_path='' as $$
declare tone text:=coalesce(nullif(a#>>array['rules',k,'tone'],''),a->>'tone');first_name text; wait_m int;
begin
 if tone like 'Personalized%' then select nullif(split_part(trim(display_name),' ',1),'') into first_name from public.profiles where user_id=u; end if;
 urgent:=urgent or coalesce(a#>>array['rules',k,'important']='true',false);
 wait_m:=case when urgent or k in ('water','meals','review','morning','weight') then 0
 when a->>'group' in ('5','10','15','30') then (a->>'group')::int else 0 end;
 insert into momentm_push.inbox(owner,slot,category,title,body,path,priority,actionable,detail,due)
 values(u,k||':'||d||':'||slot_key,k,heading,coalesce(first_name||', ','')||left(msg,205)||
 case when tone in ('Encouraging','Personalized & encouraging') then ' You’ve got this!' else '' end,destination,urgent,actionable,details,
 now()+wait_m*interval '1 minute')
 on conflict(owner,slot) do nothing;
end $$;

create or replace function momentm_push.plan_day(u uuid,a jsonb,zone text)
returns void language plpgsql set search_path='' as $$
declare local_time timestamp:=now() at time zone zone;d date:=local_time::date;dow int:=extract(isodow from d)::int-1;
 clock text:=to_char(local_time,'HH24:MI');rule jsonb;k text;at_clock text;s jsonb;w jsonb;qty numeric;goal numeric;pace numeric;
 start_at timestamp;stop_at timestamp;gap int;hours int;minutes int;idle boolean;behind boolean;fixed boolean;
 meal record;extra text;last_call boolean;pending int;rec record;cur jsonb;prev jsonb;detail text;win text;risks text;achievements text;
begin
 s:=momentm_push.daily(u,d);pending:=(s->>'remaining')::int;
 for k,rule in select key,value from jsonb_each(a->'rules') loop
 if rule->>'enabled' is distinct from 'true' or rule->'active'->>dow is distinct from 'true' then continue; end if;
 at_clock:=rule->'times'->>dow;
 if k='morning' and clock=at_clock then
 perform momentm_push.add_notice(u,a,d,k,'daily','Your day ahead',concat_ws(' · ',s->>'habits'||' habits',coalesce(s->>'plan','No workouts planned'),case when pending>0 then pending||' challenge tasks' end),'/today');
 elsif k='weight' and clock=at_clock and s->>'weight'='false' then
 perform momentm_push.add_notice(u,a,d,k,'daily','Time to weigh in','Log today’s weight when you’re ready.','/progress?weight=1');
 elsif k='review' and clock=at_clock and s->>'review'='false' then
 perform momentm_push.add_notice(u,a,d,k,'daily','Review your day',coalesce(nullif(concat_ws(' · ',
 case when s->>'habits'<>'0' then s->>'habits'||' habits' end,case when pending>0 then pending||' challenge tasks' end,
 case when s->>'workouts'<>'0' then s->>'workouts'||' workouts' end,case when jsonb_array_length(s->'meals')<2 then 'Check meals' end),''),'All caught up. Finish your review.'),'/today?review=1');
 elsif k='meals' then
 for meal in select * from (values(0,'Breakfast','11:30'::time),(1,'Lunch','15:30'),(2,'Dinner','22:00'),(3,'Snacks','21:00')) m(idx,label,cutoff) loop
 if a->'mealEnabled'->>meal.idx='true' and not ((s->'meals')?meal.label) and
 clock=to_char(d+meal.cutoff-(a->>'mealLead')::int*interval '1 minute','HH24:MI') then
 perform momentm_push.add_notice(u,a,d,k,meal.label,'Log '||lower(meal.label),'Your food log is ready.','/nutrition?date='||d);
 end if;
 end loop;
 elsif k='water' and s->'water'->>'id' is not null then
 w:=s->'water';qty:=(w->>'amount')::numeric;goal:=(w->>'goal')::numeric;
 start_at:=d+at_clock::time;stop_at:=d+(a->>'waterEnd')::time;
 if local_time<start_at or local_time>=stop_at or qty>=goal then continue; end if;
 hours:=(a->>'interval')::int;gap:=(a->>'waterGap')::int;minutes:=floor(extract(epoch from local_time-start_at)/60);
 pace:=goal*extract(epoch from local_time-start_at)/nullif(extract(epoch from stop_at-start_at),0);
 idle:=gap>0 and local_time>=greatest(start_at,(w->>'last')::timestamptz at time zone zone)+gap*interval '1 hour';
 behind:=a->>'water' in ('Behind pace','Both') and pace-qty>=goal*(a->>'waterThreshold')::int/100;
 fixed:=a->>'water' in ('At intervals','Both') and minutes>0 and minutes%nullif(hours*60,0)=0;
 if (idle or behind or fixed) and not exists(select from momentm_push.inbox where owner=u and category='water' and created>now()-hours*interval '1 hour' and slot not like 'test:%') then
 perform momentm_push.add_notice(u,a,d,k,clock,case when idle then 'No water logged in '||gap||' hours' else 'Water break' end,
 trim_scale(qty)||' '||coalesce(w->>'unit','')||' logged · '||trim_scale(goal-qty)||' left'||case when pace>qty then ' · '||round(pace-qty,1)||' to catch up' else '' end,'/today?reminders='||(w->>'id'));
 end if;
 elsif k='challenge' and (s->>'requirements')::int>0 then
 last_call:=coalesce(clock=a->>'lastChance',false);
 if pending>0 and (last_call or clock=at_clock or (a->'challengeExtras')?clock) then
 perform momentm_push.add_notice(u,a,d,k,clock,case when last_call then 'Last chance today' when clock>='20:00' then 'Still time to finish' else 'Challenge check-in' end,pending||' left · '||(s->>'tasks'),'/challenge',last_call and a->>'lastImportant'='true');
 elsif pending=0 and a->>'dailyWin'='true' then
 perform momentm_push.add_notice(u,a,d,k,'win','Challenge day '||(s->>'day')||' complete','Every requirement is checked off.','/challenge',false,false);
 end if;
 elsif k='milestones' then
 if clock=a->>'risk' or exists(select from public.habit_logs where user_id=u and log_date=d and updated_at>now()-interval '90 seconds')
 or exists(select from public.workouts where user_id=u and workout_date=d and created_at>now()-interval '90 seconds')
 or exists(select from public.food_entries where user_id=u and log_date=d and created_at>now()-interval '90 seconds')
 or exists(select from public.challenge_checks where user_id=u and check_date=d and created_at>now()-interval '90 seconds') then
 for rec in select * from momentm_push.streaks(u,d,s#>>'{water,id}') loop
 if a->'celebrations'->>rec.kind is distinct from 'true' then continue; end if;
 if rec.met and momentm_push.milestone(rec.n) and (rec.n>1 or rec.first_day) then
 perform momentm_push.add_notice(u,a,d,k,rec.series,rec.label||' · Day '||rec.n,case when rec.n=1 then 'Your first day is in the books!' else rec.n||' days in a row!' end,'/progress',rec.n>=30,false);
 elsif not rec.met and rec.n>=7 and clock=a->>'risk' then risks:=concat_ws(', ',risks,rec.label);end if;
 end loop;
 if risks is not null then perform momentm_push.add_notice(u,a,d,k,'risk','Keep your streak going',risks,'/today',a->>'riskImportant'='true');end if;
 if a->'celebrations'->>2='true' then
 for rec in select w.activity,max(w.duration_minutes) best from public.workouts w where w.user_id=u and w.workout_date=d
 group by w.activity having max(w.duration_minutes)>(select max(old.duration_minutes) from public.workouts old where old.user_id=u and old.activity=w.activity and old.workout_date<d) loop
 perform momentm_push.add_notice(u,a,d,k,'record:'||rec.activity,'New personal record',rec.best||' minutes · longest '||rec.activity||' workout yet.','/progress',true,false);
 end loop;
 end if;
 if a->'celebrations'->>5='true' and pending=0 and momentm_push.milestone((s->>'day')::int) and
 ((s->>'day')::int>1 or not exists(select from public.challenges where user_id=u and start_date<d)) then
 perform momentm_push.add_notice(u,a,d,k,'challenge','Challenge milestone','Day '||(s->>'day')||' complete!','/challenge',(s->>'day')::int>=30,false);
 end if;
 end if;
 elsif k='weekly' and clock=at_clock then
 cur:=momentm_push.week_stats(u,d);prev:=momentm_push.week_stats(u,d-7);
 win:=case when (cur->>'pct')::int>(prev->>'pct')::int then 'Habit completion up '||((cur->>'pct')::int-(prev->>'pct')::int)||' points!'
 when (cur->>'workouts')::int>(prev->>'workouts')::int then 'More workouts than last week!' else 'See how your week went.' end;
 detail:='Last 7 days · previous 7 days'||chr(10);
 for rec in select * from (values('pct','Daily habits (%)'),('workouts','Workouts'),('minutes','Workout minutes'),('cal','Avg calories logged'),('water','Avg water logged'),('weight','Weight change'),('challenge','Active challenge days met')) t(field,label) loop
 detail:=detail||rec.label||'  '||coalesce(cur->>rec.field,'—')||' · '||coalesce(prev->>rec.field,'—')||chr(10);
 end loop;
 perform momentm_push.add_notice(u,a,d,k,'report','Your weekly progress',win,'/progress',false,false,detail);
 end if;
 end loop;
end $$;

-- Keep the original live workout and habit evaluator for cancellation checks.
do $$ begin
 if to_regprocedure('momentm_push.core_schedule(timestamptz)') is null then
 alter function momentm_push.scheduled(timestamptz) rename to core_schedule;
 end if;
end $$;

create or replace function momentm_push.queue_schedule() returns void language plpgsql set search_path='' as $$
declare acc record; x record; batch record; a jsonb; u uuid; zone text; d date; dow int;
 k text;max_alerts int;used int;group_minutes int;keyid uuid;s jsonb;path text;
begin
 if not pg_try_advisory_xact_lock(765201039) then return;end if;
 delete from momentm_push.inbox where created<now()-interval '30 days';
 for acc in select p.user_id,p.preferences->'notifications' settings,
 coalesce((select name from pg_catalog.pg_timezone_names where name=p.preferences#>>'{notifications,zone}'),'UTC') tz
 from public.profiles p where exists(select from momentm_push.devices where owner=p.user_id) loop
 begin
 u:=acc.user_id;a:=acc.settings;zone:=acc.tz;d:=(now() at time zone zone)::date;dow:=extract(isodow from d)::int-1;
 group_minutes:=case when a->>'group' in ('5','10','15','30') then (a->>'group')::int else 0 end;
 max_alerts:=coalesce((a->>'limit')::int,8);
 if a->>'enabled'='true' and a->>'expanded'='true' then
 begin
 perform momentm_push.plan_day(u,a,zone);
 exception when others then raise warning 'Daily scheduler: % %',sqlstate,sqlerrm;
 end;
 end if;
 for x in select distinct c.occurrence,c.payload from momentm_push.core_schedule(now()) c join momentm_push.devices v on v.id=c.device where v.owner=u loop
 path:=x.payload->>'path';k:=case when path like '/today%' then 'habits' else 'workouts' end;
 if a->>'expanded'='true' then
 if x.payload->>'title'='Today’s workouts' and a#>>'{rules,morning,enabled}'='true' and a#>'{rules,morning,active}'->>dow='true' then continue;end if;
 if path='/challenge' and a#>>'{rules,challenge,enabled}'='true' and a#>'{rules,challenge,active}'->>dow='true' then continue;end if;
 if k='habits' and not exists(select from public.habits h where h.user_id=u and h.id::text=any(string_to_array(split_part(path,'=',2),',')) and
 (h.reminders->>'independent'='true' or h.reminder_test>now()-interval '7 minutes' or h.snooze_until>now()-interval '90 seconds' or
 not exists(select from momentm_push.inbox i where i.owner=u and i.created>now()-greatest(group_minutes,1)*interval '1 minute' and
 ((i.category='water' and h.id::text=(select preferences#>>'{water,habitId}' from public.profiles where user_id=u))
 or (i.category='meals' and h.category='nutrition') or (i.category='challenge' and exists(select from public.challenge_requirements where habit_id=h.id and user_id=u)))))) and not path like '%=all' then continue;end if;
 end if;
 insert into momentm_push.inbox(owner,slot,category,title,body,path,priority,legacy)
 values(u,'core:'||x.occurrence,k,x.payload->>'title',x.payload->>'body',path,coalesce((a#>>array['rules',k,'important'])::boolean,false),x.occurrence)
 on conflict(owner,slot) do nothing;
 end loop;
 if not exists(select from momentm_push.inbox where owner=u and sent is null and not hidden and due<=now()) then continue;end if;
 s:=momentm_push.daily(u,d);
 update momentm_push.inbox i set hidden=true where owner=u and sent is null and not hidden and slot not like 'test:%' and legacy is null and
 (a->>'enabled' is distinct from 'true' or a#>>array['rules',category,'enabled'] is distinct from 'true'
 or (category='review' and s->>'review'='true') or (category='weight' and s->>'weight'='true')
 or (category='challenge' and actionable and s->>'remaining'='0')
 or (category='water' and (s#>>'{water,amount}')::numeric>=(s#>>'{water,goal}')::numeric)
 or (category='meals' and (s->'meals')?initcap(split_part(title,' ',2)))
 or (slot like 'snooze:%' and category='workouts' and i.path like '/workouts?plan=%' and not exists(
 select from public.planned_workouts p where p.user_id=u and p.id::text=split_part(split_part(i.path,'=',2),'&',1) and not d=any(p.started_dates)
 and not exists(select from public.planned_workout_skips where plan_id=p.id and skip_date=d)
 and not exists(select from public.workouts where user_id=u and activity=p.activity and workout_date=d)))
 or (slot like 'snooze:%' and category='habits' and not exists(select from public.habits h where h.user_id=u and h.archived_at is null and h.id::text=any(string_to_array(split_part(i.path,'=',2),',')) and momentm_push.credit(h,d,d)<h.target)));
 -- Release nearby non-urgent items together, preserving the first delivery deadline.
 update momentm_push.inbox i set due=now() where i.owner=u and i.sent is null and not i.hidden and not i.priority and i.legacy is null and i.due>now()
 and i.created>=now()-group_minutes*interval '1 minute' and exists(select from momentm_push.inbox first_due where first_due.owner=u and not first_due.hidden and not first_due.priority and first_due.sent is null and first_due.due<=now() and first_due.legacy is null);
 select count(distinct bundle) into used from momentm_push.inbox where owner=u and (sent at time zone zone)::date=d and not priority;
 for batch in select array_agg(i.id order by created) ids,bool_or(priority) urgent from momentm_push.inbox i
 where owner=u and sent is null and not hidden and due<=now()
 group by case when priority or group_minutes=0 or legacy is not null then i.id end order by min(created) loop
 if a->>'expanded'='true' and not batch.urgent and max_alerts>0 and used>=max_alerts then
 update momentm_push.inbox set hidden=true where id=any(batch.ids);continue;
 end if;
 keyid:=batch.ids[1];
 update momentm_push.inbox set sent=now(),bundle=keyid where id=any(batch.ids);
 insert into momentm_push.jobs(device,occurrence,due,scheduled)
 select v.id,keyid,now(),true from momentm_push.devices v where v.owner=u on conflict(device,occurrence) do nothing;
 if not batch.urgent then used:=used+1;end if;
 end loop;
 exception when others then raise warning 'Reminder queue failed: % %',sqlstate,sqlerrm;
 end;
 end loop;
end $$;

create or replace function momentm_push.scheduled(at_time timestamptz)
returns table(device uuid,occurrence uuid,due timestamptz,payload jsonb)
language sql stable set search_path='' as $$
with live as materialized (select * from momentm_push.core_schedule(at_time)),
batches as (
 select v.id dev,i.bundle bid,i.owner,min(i.sent) fired,
 case when count(*)>1 then count(*)||' MOMENTM reminders' else min(i.title) end heading,
 case when count(*)>1 then left(string_agg(i.title,' · ' order by i.created),180) else min(i.body) end msg,
 case when count(*)>1 or bool_or(i.detail is not null) then '/today?inbox=1' else min(i.path) end destination
 from momentm_push.inbox i join momentm_push.devices v on v.owner=i.owner
 where i.sent>at_time-interval '2 minutes' and not hidden and
 (legacy is null or exists(select from live l where l.occurrence=i.legacy and l.device=v.id))
 group by v.id,i.bundle,i.owner
)
select dev,bid,fired,jsonb_build_object('type','schedule','slot',bid,'title',heading,'body',msg,
 'path',destination||case when strpos(destination,'?')>0 then '&' else '?' end||'notice='||bid,'badge',momentm_push.badge(owner)) from batches
union all select * from live where exists(select from momentm_push.jobs j where j.device=live.device and j.occurrence=live.occurrence and j.status='queued')
$$;
revoke all on all functions in schema momentm_push from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
