-- Change only the single-notification branch. Keep existing grants and customizations.
do $patch$
declare
 definition text := pg_get_functiondef('public.momentm_inbox(text,text,integer)'::regprocedure);
 previous text := $old$elsif cmd in ('read','delete') then
 update momentm_push.inbox set seen=true,hidden=hidden or cmd='delete' where owner=u and (id=item::uuid or bundle=item::uuid);$old$;
 replacement text := $new$elsif cmd in ('read','read_one','unread','delete','delete_one') then
 update momentm_push.inbox set seen=(cmd<>'unread'),hidden=(cmd in ('delete','delete_one'))
 where owner=u and id=item::uuid and sent is not null and not hidden;$new$;
begin
 if strpos(definition,replacement)>0 then return; end if;
 if strpos(definition,previous)=0 then
   raise exception 'Unexpected inbox version. No changes made.';
 end if;
 execute replace(definition,previous,replacement);
end $patch$;
