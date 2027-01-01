-- Reuse the existing scheduler, per-account limits, queue and device registrations.
begin;
do $$
begin
 if to_regclass('public.entry_drafts') is null or
    to_regprocedure('momentm_push.timer_notices()') is null or
    to_regprocedure('momentm_push.queue_before_timers()') is null then
   raise exception 'Install drafts and the active workout scheduler first';
 end if;
 if to_regprocedure('momentm_push.plan_day_before_drafts(uuid,jsonb,text)') is null then
   alter function momentm_push.plan_day(uuid,jsonb,text) rename to plan_day_before_drafts;
 end if;
end $$;

create or replace function momentm_push.draft_notices(u uuid,a jsonb,zone text)
returns void language plpgsql set search_path='' as $$
declare
 local_time timestamp:=now() at time zone zone;
 daily boolean:=to_char(local_time,'HH24:MI')=coalesce(a->>'draftTime','21:00');
 n int:=0; x record; minutes int; edited timestamptz; label text;
begin
 if a->>'enabled' is distinct from 'true' or a#>>'{rules,drafts,enabled}' is distinct from 'true' then return; end if;
 -- Rebuild any unsent notice from current revisions if the previous queue pass failed.
 delete from momentm_push.inbox where owner=u and category='drafts' and sent is null and not hidden;
 for x in select d.revision,d.content->>'category' kind,d.content->>'updated' changed,
   a#>>array['draftReminders',d.content->>'category','delay'] wait_minutes
   from public.entry_drafts d
   where d.user_id=u and d.content is not null and d.id<>'workout:active'
   and a#>>array['draftReminders',d.content->>'category','enabled']='true'
 loop
   label:=case x.kind when 'journal' then 'journal entry' when 'workout' then 'workout log'
     when 'plan' then 'workout plan' when 'food' then 'food log' when 'recipe' then 'recipe'
     when 'meal' then 'saved meal' when 'habit' then 'habit' when 'challenge' then 'challenge'
     when 'checkin' then 'end-of-day review' end;
   if label is null then continue; end if;
   if x.wait_minutes='0' then
     n:=n+1;
   elsif x.wait_minutes in ('5','15','30','60','120','240') then
     minutes:=x.wait_minutes::int;
     begin
       edited:=x.changed::timestamptz;
     exception when invalid_datetime_format or datetime_field_overflow then continue;
     end;
     -- Five-minute recovery window, keyed by revision so retries never send twice.
     if now()>=edited+minutes*interval '1 minute' and now()<edited+(minutes+5)*interval '1 minute' then
       perform momentm_push.add_notice(u,a||'{"group":0}'::jsonb,(edited at time zone 'UTC')::date,
         'drafts',x.revision::text,'Unfinished '||label,'Pick up where you left off in Drafts.','/drafts',false,false);
     end if;
   end if;
 end loop;
 if daily and n>0 then
   perform momentm_push.add_notice(u,a||'{"group":0}'::jsonb,local_time::date,
     'drafts','summary','Daily draft summary',
     case when n=1 then 'You have one unfinished draft.' else 'You have '||n||' unfinished drafts.' end,
     '/drafts',false,false);
 end if;
end $$;

create or replace function momentm_push.plan_day(u uuid,a jsonb,zone text)
returns void language plpgsql set search_path='' as $$
begin
 begin
   perform momentm_push.draft_notices(u,a,zone);
 exception when others then raise warning 'Draft reminders skipped (%)',sqlstate;
 end;
 perform momentm_push.plan_day_before_drafts(u,a,zone);
end $$;
revoke all on function momentm_push.plan_day(uuid,jsonb,text),
  momentm_push.plan_day_before_drafts(uuid,jsonb,text),momentm_push.draft_notices(uuid,jsonb,text)
  from public,anon,authenticated;
commit;
