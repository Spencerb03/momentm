-- Apply to Dev after push-dev.sql and the payload-aware Edge worker.
begin;
alter table public.planned_workouts
 add column if not exists reminder jsonb,
 add column if not exists reminder_dates jsonb not null default '{}',
 add column if not exists started_dates date[] not null default '{}',
 add column if not exists distance numeric(8,2) check(distance>0),
 add column if not exists distance_unit text check(distance_unit in ('mi','km','m','yd'));

create or replace function public.set_workout_occurrence(plan uuid,day_key date,action text,options jsonb)
returns public.planned_workouts language plpgsql security invoker set search_path='' as $$
declare result public.planned_workouts;
begin
 if action not in ('start','reminder') or day_key is null then raise exception 'Invalid action'; end if;
 update public.planned_workouts p set
 started_dates=case when action='start' and not day_key=any(started_dates) then array_append(started_dates,day_key) else started_dates end,
 reminder_dates=case when action<>'reminder' then reminder_dates when options is null then reminder_dates-day_key::text
 else jsonb_set(reminder_dates,array[day_key::text],options) end
 where id=plan and user_id=auth.uid() and (plan_date=day_key or
 (day_key>=start_date and extract(isodow from day_key)::int-1=any(weekdays)))
 and not exists(select from public.planned_workout_skips where plan_id=plan and skip_date=day_key)
 returning * into result;
 if not found then raise exception 'Workout changed'; end if;
 return result;
end $$;
revoke all on function public.set_workout_occurrence(uuid,date,text,jsonb) from public,anon;
grant execute on function public.set_workout_occurrence(uuid,date,text,jsonb) to authenticated;

create table if not exists public.schedule_events(
 id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references auth.users on delete cascade,
 title text not null check(length(trim(title)) between 1 and 64),
 start_time time not null,event_date date not null,reminder jsonb,publish boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.schedule_events enable row level security;
grant select,insert,delete,update on public.schedule_events to authenticated;
drop policy if exists own_events on public.schedule_events;
create policy own_events on public.schedule_events for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create index if not exists schedule_events_day on public.schedule_events(user_id,event_date);
create or replace trigger schedule_events_updated before update on public.schedule_events for each row execute function public.set_updated_at();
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
      from public.planned_workouts p where p.user_id = f.user_id), '[]'::jsonb) ||
      coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'event_title',e.title,'start_time',e.start_time,
        'plan_date',e.event_date,'start_date',e.event_date,'updated_at',e.updated_at))
        from public.schedule_events e where e.user_id=f.user_id and e.publish),'[]'::jsonb),

    'skips', coalesce((
      select jsonb_agg(jsonb_build_object('plan_id', s.plan_id, 'skip_date', s.skip_date))
      from public.planned_workout_skips s where s.user_id = f.user_id), '[]'::jsonb)
  ) end
  from (select (select c.user_id from public.calendar_feeds c where c.token = feed_token) as user_id) f;
$$;

revoke all on function public.calendar_feed(uuid) from public;
grant execute on function public.calendar_feed(uuid) to anon, authenticated;

-- Use live activity credit and challenge exemptions, including unlinked workout checks.
create or replace function momentm_push.challenge_due(who uuid, d date)
returns boolean language sql stable set search_path='' as $$
 select exists(
 select from public.challenges c join public.challenge_requirements r on r.challenge_id=c.id and r.user_id=who
 left join public.habits h on h.id=r.habit_id and h.user_id=who
 left join public.habit_logs l on l.user_id=who and l.log_date=d and l.habit_id=h.id
 where c.user_id=who and c.status='active' and d>=c.start_date
 and d-c.start_date < c.length_days+coalesce((select sum(end_date-start_date) from public.challenge_pauses where challenge_id=c.id and end_date<=d),0)
 and not exists(select from public.challenge_pauses where challenge_id=c.id and start_date<=d and (end_date is null or end_date>d))
 and not exists(select from public.challenge_cheat_days where challenge_id=c.id and day_date=d and c.mode='flexible')
 and not exists(select from public.challenge_exemptions where requirement_id=r.id and exempt_date=d)
 and ((h.id is null and r.label ~* '(workout|exercise|training)' and not exists(
 select from public.challenge_checks where requirement_id=r.id and check_date=d))
 or ((h.category='exercise' or h.workout_activities is not null) and h.goal_direction='at_least' and
 coalesce(l.value,0)+coalesce((select sum(case
 when h.tracking_type='checkbox' then 1
 when lower(trim(h.unit)) in ('minutes','minute','min','mins') then w.duration_minutes
 when lower(trim(h.unit)) in ('hours','hour','h','hr','hrs') then round(w.duration_minutes/60.0,2)
 else round(w.distance*(case w.distance_unit when 'mi' then 1609.344 when 'km' then 1000 when 'yd' then .9144 else 1 end)/
 (case lower(trim(h.unit)) when 'mi' then 1609.344 when 'km' then 1000 when 'yd' then .9144 when 'm' then 1 end),2) end)
 from public.workouts w where w.user_id=who and w.workout_date=d and ('any'=any(h.workout_activities) or w.activity=any(h.workout_activities))),0)
 < case when h.tracking_type='checkbox' then 1 else coalesce(r.target,h.target) end)))
$$;

-- Only the current minute and the previous minute can produce a job.
-- Re-evaluate at claim time so edits, skips and starts cancel queued reminders.
create or replace function momentm_push.scheduled(at_time timestamptz)
returns table(device uuid,occurrence uuid,due timestamptz,payload jsonb)
language sql stable set search_path='' as $$
with accounts as materialized (
 select p.user_id u,split_part(trim(p.display_name),' ',1) first_name,a,z.name zone,
 (at_time at time zone z.name)::date today,a#>'{rules,workouts}' rule
 from public.profiles p cross join lateral (select p.preferences->'notifications' a) prefs
 join pg_catalog.pg_timezone_names z on z.name=a->>'zone'
 where a->>'enabled'='true' and exists(select from momentm_push.devices v where v.owner=p.user_id)
), days as (
 select *,today+i d from accounts cross join generate_series(-1,1) i
), enabled as materialized (
 select *,coalesce(nullif(rule->>'tone',''),a->>'tone') tone
 from days where rule->>'enabled'='true' and rule->'active'->>(extract(isodow from d)::int-1)='true'
), ranked as (
 select e.*,p.id,p.start_time,p.duration_minutes,p.activity,p.setting,p.distance,p.distance_unit,p.started_dates,
 coalesce(p.reminder_dates->d::text,p.reminder,a->'byActivity'->p.activity) config,
 row_number() over(partition by u,d,p.activity order by p.start_time,p.created_at,p.id) seq
 from enabled e join public.planned_workouts p on p.user_id=u and
 (p.plan_date=d or (p.start_date<=d and extract(isodow from d)::int-1=any(p.weekdays)))
 where not exists(select from public.planned_workout_skips s where s.plan_id=p.id and s.skip_date=d)
), pending as materialized (
 select *,case activity when 'swim' then 'Swimming' when 'strength' then 'Strength training'
 when 'cycle' then case setting when 'outdoor' then 'Bike ride' else 'Cycling' end else initcap(activity) end label,
 (d+start_time) at time zone zone begins
 from ranked where start_time is not null and not d=any(started_dates) and config->'leads' is distinct from '[]'::jsonb
 and seq>(select count(*) from public.workouts w where w.user_id=u and w.workout_date=d and w.activity=ranked.activity)
), slots as (
 select p.*,n,case when n>=0 then begins-n*interval '1 minute'
 else begins+(coalesce(duration_minutes,60)-n)*interval '1 minute' end fire
 from pending p cross join unnest(array[120,90,60,45,30,15,10,5,0,-15,-30,-60,-90,-120]) n
 where (n>=0 and coalesce(config->'leads',a->'leads') @> to_jsonb(n))
 or (n<0 and coalesce(config->>'late',a->>'late')=(-n)::text)
), ready as materialized (
 select * from slots where fire<=at_time and fire>at_time-interval '90 seconds'
), alerts as (
 select u,d,id::text||':'||extract(epoch from begins)::text||':'||n slot,fire,
 label||case when n>0 then ' in '||n||' min' when n=0 then ' starts now' else ' · Still planning to train?' end title,
 concat_ws(' · ',to_char(d+start_time,'FMHH12:MI AM'),duration_minutes||' min',trim_scale(distance)||' '||distance_unit)||
 case when tone like 'Personalized%' then coalesce(' · '||nullif(first_name,'')||',','') else '' end||
 case when tone='Personalized & encouraging' and n=15 then
 ' '||(select count(*) from public.workouts w where w.user_id=u and w.workout_date between d-extract(isodow from d)::int+1 and d)||' workouts this week. Keep going!'
 when tone='Personalized & encouraging' and n=60 then
 coalesce((select ' '||(min(i)-1)||'-day streak. Keep it going!' from generate_series(1,366) i
 where not exists(select from public.workouts w where w.user_id=u and w.workout_date=d-i) having min(i)>1),' You’ve got this!')
 when tone in ('Encouraging','Personalized & encouraging') then ' You’ve got this!'
 when tone='Personalized' then ' your plan is ready.' else '' end||
 case when a->>'challengeWorkout'<>'' and momentm_push.challenge_due(u,d) then ' · Challenge workout pending' else '' end body,
 '/workouts?plan='||id||'&day='||d path
 from ready
 union all
 select u,d,'overview:'||d,(d+(a->>'overview')::time) at time zone zone,'Today’s workouts',
 left(string_agg(label||' '||to_char(d+start_time,'FMHH12:MI AM'),', ' order by start_time),200),'/workouts?day='||d
 from pending where a->>'overview' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and begins>at_time
 group by u,d,a,zone
 union all
 select u,d,'challenge:'||d,fire,'Challenge workout','Your workout goal is still open today.','/challenge'
 from enabled e cross join lateral (select (d+case when a->>'challengeWorkout' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then (a->>'challengeWorkout')::time end) at time zone zone fire) t
 where fire<=at_time and fire>at_time-interval '90 seconds' and momentm_push.challenge_due(u,d)
 and not exists(select from slots s where s.u=e.u and s.d=e.d and abs(extract(epoch from (s.fire-t.fire)))<=600)
 union all
 select u,d,v.id::text||':'||d||':'||v.start_time||':'||n,((d+v.start_time) at time zone zone)-n*interval '1 minute',
 v.title,to_char(d+v.start_time,'FMHH12:MI AM')||case when n=0 then ' · Starting now' else ' · In '||n||' min' end,
 '/workouts?event='||v.id||'&day='||d
 from days join public.schedule_events v on v.user_id=u and v.event_date=d
 cross join unnest(array[120,90,60,45,30,15,10,5,0]) n
 where coalesce(v.reminder,a->'eventTiming')->'leads' @> to_jsonb(n)
)
select v.id,md5(slot)::uuid,fire,jsonb_build_object('type','schedule','slot',md5(slot),'title',title,'body',body,'path',path)
from alerts join momentm_push.devices v on v.owner=u and v.enrolled<=fire
where fire<=at_time and fire>at_time-interval '90 seconds'
$$;

alter table momentm_push.jobs add column if not exists scheduled boolean not null default false;
create or replace function momentm_push.queue_schedule() returns void language sql set search_path='' as $$
 insert into momentm_push.jobs(device,occurrence,due,scheduled)
 select device,occurrence,due,true from momentm_push.scheduled(now())
 on conflict(device,occurrence) do nothing
$$;
revoke all on function momentm_push.scheduled(timestamptz),momentm_push.queue_schedule(),momentm_push.challenge_due(uuid,date) from public,anon,authenticated;
create or replace function public.momentm_claim(nonce uuid, candidate jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare identity_pair jsonb; batch jsonb;
begin
  update momentm_push.sender set ticket=null,last_run=now()
    where ticket=nonce and requested>now()-interval '45 seconds';
  if not found then return null; end if;
  select decrypted_secret::jsonb into identity_pair from vault.decrypted_secrets where name='momentm_vapid_v1';
  if identity_pair is null then
    if exists(select from momentm_push.sender where public_key is not null) then raise exception 'Missing signing identity'; end if;
    perform vault.create_secret(candidate::text,'momentm_vapid_v1');
    identity_pair:=candidate;
    update momentm_push.sender set public_key=identity_pair->>'publicKey' where singleton;
  end if;
  with live as materialized (select * from momentm_push.scheduled(now())), due as (
    select id from momentm_push.jobs j where (not scheduled or exists(select from live l where l.device=j.device and l.occurrence=j.occurrence)) and status='queued' and due<=now()
      and due>now()-interval '2 minutes' order by due limit 20 for update skip locked
  ), claimed as (
    update momentm_push.jobs j set status='sending' from due where j.id=due.id returning j.id,j.device,j.occurrence
  )
  select jsonb_agg(jsonb_build_object('id',c.id,'endpoint',d.endpoint,'keys',d.keys,'payload',l.payload))
    into batch from claimed c join momentm_push.devices d on d.id=c.device left join live l on l.device=c.device and l.occurrence=c.occurrence;
  return jsonb_build_object('identity',identity_pair,'jobs',coalesce(batch,'[]'::jsonb));
end $$;
select cron.schedule('momentm-workout-reminders','* * * * *','select momentm_push.queue_schedule()');
commit;
