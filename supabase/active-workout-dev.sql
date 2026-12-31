-- Development only. Reuse the existing minute schedule, inbox, limits and push queue.
begin;
do $$ begin
 if position('nnyjgksukpklobtmcqwt.supabase.co' in pg_get_functiondef('momentm_push.tick()'::regprocedure))=0
 or to_regclass('public.entry_drafts') is null
 or to_regprocedure('momentm_push.queue_schedule()') is null
 or not exists(select from cron.job where jobname='momentm-workout-reminders') then
   raise exception 'Expected momentm-dev with drafts and reminders installed';
 end if;
 if to_regprocedure('momentm_push.queue_before_timers()') is null then
   alter function momentm_push.queue_schedule() rename to queue_before_timers;
 end if;
end $$;

create or replace function momentm_push.timer_notices() returns void
language plpgsql set search_path='' as $$
declare x record; a jsonb; t jsonb; delay_min integer; local_day date; started timestamptz;
begin
 for x in
   select d.user_id, d.content#>'{fields,log,timer}' timer, d.content#>>'{fields,recordId}' session_id,
          p.preferences->'notifications' prefs
   from public.entry_drafts d join public.profiles p on p.user_id=d.user_id
   where d.id='workout:active' and d.content is not null
   and exists(select from momentm_push.devices v where v.owner=d.user_id)
 loop
   begin
     a:=x.prefs; t:=x.timer;
     if a->>'enabled' is distinct from 'true' or a#>>'{rules,workouts,enabled}' is distinct from 'true'
       or t->>'start' is null or t->>'stopped' is not null or t->>'end' is not null
       or x.session_id is null then continue; end if;
     local_day:=(now() at time zone coalesce(nullif(a->>'zone',''),'UTC'))::date;
     if (a#>'{rules,workouts,active}')->>(extract(isodow from local_day)::int-1) is distinct from 'true'
       then continue; end if;
     delay_min:=coalesce((a->>'timerDelay')::integer,120);
     if delay_min<=0 then continue; end if;
     delay_min:=greatest(delay_min,coalesce((t->>'planned')::int+30,0));
     started:=to_timestamp((t->>'start')::double precision/1000);
     if now()<started + delay_min*interval '1 minute' + coalesce((t->>'paused')::bigint,0)*interval '1 millisecond'
       or started<now()-interval '7 days'
       or exists(select from public.workouts w where w.user_id=x.user_id and w.id=x.session_id::uuid)
       then continue; end if;
     perform momentm_push.add_notice(x.user_id,a||'{"group":0}'::jsonb,(started at time zone 'UTC')::date,
       'workouts','timer-'||x.session_id,'Workout still running',
       'Still going? Resume your workout or finish and adjust the end time.',
       '/workouts?draft=workout%3Aactive',false,false);
   exception when others then raise warning 'Active timer skipped (%)',sqlstate;
   end;
 end loop;
end $$;

create or replace function momentm_push.queue_schedule() returns void
language plpgsql set search_path='' as $$
begin
 begin
   perform momentm_push.timer_notices();
 exception when others then raise warning 'Timer reminders unavailable (%)',sqlstate;
 end;
 perform momentm_push.queue_before_timers();
end $$;
revoke all on function momentm_push.queue_schedule(),momentm_push.queue_before_timers(),momentm_push.timer_notices()
 from public,anon,authenticated;
commit;
