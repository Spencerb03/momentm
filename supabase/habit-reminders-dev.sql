-- Dev only. Requires workout-reminders-dev.sql. Keep the existing dispatch and claim paths.
begin;
alter table public.habits
 add column if not exists reminders jsonb,
 add column if not exists reminder_test timestamptz,
 add column if not exists snooze_until timestamptz;

create or replace function public.snooze_habit(habit uuid,minutes int)
returns void language plpgsql security invoker set search_path='' as $$
declare zone text; wake timestamptz:=now()+minutes*interval '1 minute';
begin
 select preferences#>>'{notifications,zone}' into zone from public.profiles
 where user_id=auth.uid() and preferences#>>'{notifications,enabled}'='true'
 and preferences#>>'{notifications,rules,habits,enabled}'='true';
 if minutes is null or minutes not in (5,10,15,30,60) or zone is null or
 (wake at time zone zone)::date<>(now() at time zone zone)::date then raise exception 'Unavailable'; end if;
 update public.habits set snooze_until=wake,reminder_test=null
 where id=habit and user_id=auth.uid() and archived_at is null and goal_direction='at_least';
 if not found then raise exception 'Habit unavailable'; end if;
end $$;
revoke all on function public.snooze_habit(uuid,int) from public,anon;
grant execute on function public.snooze_habit(uuid,int) to authenticated;

-- Match the app's workout credit. Manual entries and workout contributions are additive.
create or replace function momentm_push.credit(h public.habits,from_day date,to_day date)
returns numeric language sql stable set search_path='' as $$
 select coalesce((select sum(value) from public.habit_logs where habit_id=h.id and user_id=h.user_id and log_date between from_day and to_day),0)
 +coalesce((select sum(case when h.tracking_type='checkbox' then 1
 when lower(trim(h.unit)) in ('minutes','minute','min','mins') then w.duration_minutes
 when lower(trim(h.unit)) in ('hours','hour','h','hr','hrs') then round(w.duration_minutes/60.0,2)
 else round(w.distance*(case w.distance_unit when 'mi' then 1609.344 when 'km' then 1000 when 'yd' then .9144 else 1 end)/
 (case lower(trim(h.unit)) when 'mi' then 1609.344 when 'km' then 1000 when 'yd' then .9144 when 'm' then 1 end),2) end)
 from public.workouts w where w.user_id=h.user_id and w.workout_date between from_day and to_day
 and ('any'=any(h.workout_activities) or w.activity=any(h.workout_activities))),0)
$$;

do $$ begin
 if to_regprocedure('momentm_push.workout_schedule(timestamptz)') is null then
   alter function momentm_push.scheduled(timestamptz) rename to workout_schedule;
 end if;
end $$;

create or replace function momentm_push.scheduled(at_time timestamptz)
returns table(device uuid,occurrence uuid,due timestamptz,payload jsonb)
language sql stable set search_path='' as $$
with workouts as materialized (select * from momentm_push.workout_schedule(at_time)),
accounts as materialized (
 select p.user_id u,split_part(trim(p.display_name),' ',1) first_name,a,z.name zone,
 (at_time at time zone z.name)::date d,a#>'{rules,habits}' rule,
 case when p.preferences->>'week_start'='0' then 0 else 1 end wk,p.preferences->'water' water
 from public.profiles p cross join lateral (select p.preferences->'notifications' a) prefs
 join pg_catalog.pg_timezone_names z on z.name=a->>'zone'
 where a->>'enabled'='true' and a#>>'{rules,habits,enabled}'='true'
 and exists(select from momentm_push.devices v where v.owner=p.user_id)
), base as materialized (
 select ac.*,h.id,h.name,h.frequency,h.tracking_type,h.unit,h.workout_activities,h.reminders r,
 h.reminder_test,h.snooze_until,h.category,extract(isodow from d)::int-1 dow,
 coalesce(nullif(rule->>'tone',''),a->>'tone') tone,
 (extract(dow from d)::int+7-wk)%7+1 elapsed,
 momentm_push.credit(h,case when h.frequency='weekly' then d-(extract(dow from d)::int+7-wk)%7 else d end,d) progress,
 coalesce(case when h.tracking_type='numeric' and h.frequency='daily'
 and not coalesce(water->>'separate'='true' and water->>'habitId'=h.id::text,false) then link.target end,h.target) goal,
 link.id is not null linked
 from accounts ac join public.habits h on h.user_id=u
 left join lateral (
 select req.id,req.target from public.challenge_requirements req join public.challenges c on c.id=req.challenge_id
 where req.habit_id=h.id and req.user_id=u and c.user_id=u and c.status='active' and d>=c.start_date
 and d-c.start_date<c.length_days+coalesce((select sum(end_date-start_date) from public.challenge_pauses where challenge_id=c.id and end_date<=d),0)
 and not exists(select from public.challenge_pauses where challenge_id=c.id and start_date<=d and (end_date is null or end_date>d))
 and not exists(select from public.challenge_cheat_days where challenge_id=c.id and day_date=d and c.mode='flexible')
 and not exists(select from public.challenge_exemptions where requirement_id=req.id and exempt_date=d)
 order by req.target nulls last,req.sort_order limit 1
 ) link on true
 where h.archived_at is null and h.goal_direction='at_least' and (h.created_at at time zone zone)::date<=d
), eligible as materialized (
 select *,coalesce(a->>'habits','Individual and summary')<>'Summary only' individual,
 case when a->>'group' in ('5','10','15','30') then (a->>'group')::int else 0 end gap
 from base where progress<goal
), candidates as (
 select e.*,slot.fire,slot.kind from eligible e cross join lateral (
 -- The base reminder and any follow-ups are restricted to this local day.
 select ((d+clock::time) at time zone zone)+i*interval '1 minute'*
 (case when r->>'follow' in ('5','10','15','30','60','90','120','180') then (r->>'follow')::int else 30 end) fire,'single' kind
 from jsonb_array_elements_text(case when jsonb_typeof(r->'times'->dow)='array' then r->'times'->dow else '[]' end) clock
 cross join generate_series(0,case when r->>'repeats' ~ '^[1-5]$' then (r->>'repeats')::int else 0 end) i
 where individual and r->>'individual'='true' and clock ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
 union all
 select (d+(r->>'extra')::time) at time zone zone,'single'
 where individual and r->>'individual'='true' and frequency='weekly' and progress*7<goal*elapsed and r->>'pace'='true'
 and r->'times'->dow->0 is not null and r->>'extra' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
 union all
 select (d+clock::time) at time zone zone,'summary'
 from jsonb_array_elements_text(jsonb_build_array(rule->'times'->dow)||
 case when jsonb_typeof(a->'habitExtras')='array' then a->'habitExtras' else '[]' end) clock
 where rule->'active'->>dow='true' and a->>'habits'<>'Individual only' and coalesce(r->>'summary','true')='true'
 and clock ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
 union all
 select reminder_test+i*interval '1 minute','test' from unnest(array[2,5]) i
 where individual and reminder_test is not null and (reminder_test at time zone zone)::date=d
 union all
 select snooze_until,'snooze' where snooze_until is not null and (snooze_until at time zone zone)::date=d
 ) slot where (snooze_until is null or slot.fire>=snooze_until) and (slot.fire at time zone zone)::date=d
), slots as (
 select *,case when kind in ('test','snooze') or r->>'group'='Separate' then 0
 when kind='single' and r->>'repeats' ~ '^[1-5]$' and r->>'follow' in ('5','10','15','30')
 then least((r->>'follow')::int,case when r->>'group'='Together' then greatest(gap,1) else gap end)
 when r->>'group'='Together' then greatest(gap,1) else gap end span
 from candidates where fire between at_time-interval '32 minutes' and at_time+interval '30 minutes'
), buckets as (
 select *,case when span=0 then fire else date_bin(span*interval '1 minute',fire,d::timestamp at time zone zone) end bucket,
 case when span=0 and kind<>'summary' then id::text else 'group:'||span end pack
 from slots
), grouped as (
 select *,max(fire) over(partition by u,bucket,pack) send_at from buckets
), ready as (
 select distinct on (u,id,send_at) * from grouped g
 where send_at<=at_time and send_at>at_time-interval '90 seconds'
 and (kind in ('test','snooze') or r->>'independent'='true' or not exists(
 select from workouts w join momentm_push.devices v on v.id=w.device where v.owner=g.u and
 ((linked and w.payload->>'path'='/challenge') or
 (workout_activities is not null and exists(select from public.planned_workouts p where p.user_id=g.u
 and w.payload->>'path' like '/workouts?plan='||p.id||'&%' and ('any'=any(workout_activities) or p.activity=any(workout_activities)))))))
 order by u,id,send_at,kind='summary' desc
), bundles as (
 select u,d,first_name,tone,send_at,pack,count(*) n,bool_or(kind='summary') summary,
 string_agg(id::text,',' order by id) ids,
 string_agg(case when linked then 'Challenge · ' else '' end||name,', ' order by name) names,
 min(case when tracking_type='numeric' or frequency='weekly' then trim_scale(progress)||'/'||trim_scale(goal)||coalesce(' '||unit,'')||' · '||trim_scale(goal-progress)||' left' else 'Still on your list today.' end) detail
 from ready group by u,d,first_name,tone,send_at,pack
), messages as (
 select *,md5('habits:'||u||':'||extract(epoch from send_at)||':'||pack) slot,
 (select count(*) filter(where progress>=goal)||'/'||count(*) from base b where b.u=bundles.u and coalesce(r->>'summary','true')='true') total
 from bundles
)
select * from workouts
union all
select v.id,slot::uuid,send_at,jsonb_build_object('type','schedule','slot',slot,
 'title',case when summary then total||' habits complete' when n>1 then n||' habits remaining' else left(names,100) end,
 'body',case when tone like 'Personalized%' and nullif(first_name,'') is not null then first_name||', ' else '' end||
 case when summary or n>1 then left(names,165)||case when length(names)>165 then '…' else '' end else detail end||
 case when tone in ('Encouraging','Personalized & encouraging') then ' You’ve got this!' else '' end,
 'path','/today?reminders='||case when n>24 then 'all' else ids end)
from messages join momentm_push.devices v on v.owner=u and v.enrolled<=send_at
$$;
revoke all on function momentm_push.credit(public.habits,date,date),momentm_push.scheduled(timestamptz) from public,anon,authenticated;
commit;
