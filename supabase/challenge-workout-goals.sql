begin;
alter table public.challenge_requirements
  add column if not exists workout_rule jsonb,
  add column if not exists previous_rules jsonb not null default '[]'::jsonb,
  add column if not exists rule_version integer not null default 0;

-- Match workout credit in the reminder queue to the active checklist.
create or replace function momentm_push.workout_goal_met(uid uuid,cid uuid,d date,rule jsonb,label_text text,version_no integer)
returns boolean language plpgsql stable set search_path='' as $$
declare
 first_day date:=d; min_minutes int; needed int:=1; completed int; outdoor boolean;
 remaining int; available int; weekly boolean:=rule->>'frequency'='weekly';
begin
 if rule is null then
   if version_no>0 then return false; end if;
   if lower(trim(label_text))='two 45-minute workouts (one outdoors)' then
     select count(*),bool_or(setting='outdoor') into completed,outdoor from public.workouts
       where user_id=uid and workout_date=d and duration_minutes>=45;
     return completed>=2 and coalesce(outdoor,false);
   elsif lower(trim(label_text))='45 minutes of activity' then
     return (select coalesce(sum(duration_minutes),0)>=45 from public.workouts where user_id=uid and workout_date=d);
   end if;
   min_minutes:=substring(lower(trim(label_text)) from '^(?:(?:1|one|a) )?([0-9]+)\s*[- ]?\s*min(?:ute)?s?\s*(?:workout|exercise)(?: (?:per day|daily|a day))?$')::int;
   if min_minutes is null then return false; end if;
 else
   min_minutes:=(rule->>'minutes')::int;
   if weekly then
     select greatest(c.start_date,d-extract(isodow from d)::int+1),
       c.length_days-(d-c.start_date+1)+coalesce((select sum(end_date-start_date) from public.challenge_pauses
       where challenge_id=cid and end_date<=d),0) into first_day,remaining
       from public.challenges c where c.id=cid and c.user_id=uid;
     if remaining>0 and extract(isodow from d)<7 then return true; end if;
     select count(*) into available from generate_series(0,d-first_day) i
       where not exists(select from public.challenge_pauses p where p.challenge_id=cid and p.start_date<=d-i and (p.end_date is null or p.end_date>d-i));
     needed:=least((rule->>'days')::int,greatest(1,available));
   end if;
 end if;
 select case when rule->>'distinctDays'='false' then count(*) else count(distinct workout_date) end into completed
 from public.workouts w where w.user_id=uid and w.workout_date between first_day and d and w.duration_minutes>=min_minutes
 and not exists(select from public.challenge_pauses p where p.challenge_id=cid and p.start_date<=w.workout_date and (p.end_date is null or p.end_date>w.workout_date));
 return completed>=needed;
exception when invalid_text_representation or numeric_value_out_of_range then return false;
end $$;
revoke all on function momentm_push.workout_goal_met(uuid,uuid,date,jsonb,text,int) from public,anon,authenticated;

do $patch$
declare
 daily text:=pg_get_functiondef('momentm_push.daily(uuid,date)'::regprocedure);
 due text:=pg_get_functiondef('momentm_push.challenge_due(uuid,date)'::regprocedure);
 old_daily text:='case when h.id is null then not exists(select from public.challenge_checks where requirement_id=r.id and check_date=d)';
 old_due text:=$old$h.id is null and r.label ~* '(workout|exercise|training)' and not exists(
 select from public.challenge_checks where requirement_id=r.id and check_date=d)$old$;
begin
 if position('momentm_push.workout_goal_met' in daily)=0 then
   if position(old_daily in daily)=0 then raise exception 'Unexpected daily scheduler version'; end if;
   execute replace(daily,old_daily,$sql$case when h.id is null then
    not momentm_push.workout_goal_met(u,r.challenge_id,d,r.workout_rule,r.label,r.rule_version)
    and (r.workout_rule is not null or not exists(select from public.challenge_checks where requirement_id=r.id and check_date=d))$sql$);
 end if;
 if position('momentm_push.workout_goal_met' in due)=0 then
   if position(old_due in due)=0 then raise exception 'Unexpected workout scheduler version'; end if;
   execute replace(due,old_due,$sql$h.id is null and (r.workout_rule is not null or r.label ~* '(workout|exercise|training)')
    and not momentm_push.workout_goal_met(who,r.challenge_id,d,r.workout_rule,r.label,r.rule_version)
    and (r.workout_rule is not null or not exists(select from public.challenge_checks where requirement_id=r.id and check_date=d))$sql$);
 end if;
end $patch$;
notify pgrst,'reload schema';
commit;
