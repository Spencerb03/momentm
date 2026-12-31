// Use the same isolated PGlite fixture as the workout scheduler tests.
import { db, sql, read, check } from "./test-workout-reminders.mjs";
import assert from "node:assert/strict";
await sql(read("habit-reminders-dev"));
await sql(`update profiles set preferences=jsonb_set(preferences,'{notifications}',preferences->'notifications'||
 '{"habits":"Individual and summary","group":10,"habitExtras":["14:00"]}'::jsonb);
update profiles set preferences=jsonb_set(preferences,'{notifications,rules,habits}',
 '{"enabled":true,"active":[true,true,true,true,true,true,true],"times":["18:00","18:00","18:00","18:00","18:00","18:00","18:00"]}');
insert into habits(name,tracking_type,target,unit,created_at,reminders) values
 ('Read','numeric',30,'min','2025-01-01','{"individual":true,"times":[[],["09:00"]],"follow":15,"repeats":1}'),
 ('Stretch','checkbox',1,null,'2025-01-01',null);
insert into habit_logs(habit_id,log_date,value) select id,'2026-06-02',20 from habits where name='Read';`);
assert.match((await check("09:00", 1)).body, /20\/30 min · 10 left/);
await check("09:15", 1);
await sql(`update habits set reminders=reminders||'{"follow":5}' where name='Read'`);
await check("09:00", 1);
await check("09:05", 1);
await sql(`update habits set reminders=reminders||'{"follow":15}' where name='Read'`);
await check("14:00", 1);
assert.match((await check("18:00", 1)).body, /Read, Stretch/);
await sql(`update habits set reminders='{"individual":true,"times":[[],["09:04"]]}' where name='Stretch'`);
await check("09:00", 0);
assert.match((await check("09:04", 1)).body, /Read, Stretch/);
await sql(`update habits set reminders=reminders||'{"group":"Separate"}' where name='Stretch'`);
await check("09:00", 1);
await check("09:04", 1);
await sql("update habits set reminders=null where name='Stretch';update habit_logs set value=30");
await check("09:15", 0);
assert.match((await check("18:00", 1)).title, /1\/2/);
await sql(`update habits set goal_direction='at_most' where name='Stretch';
update habits set reminder_test='2026-06-02 08:00-04' where name='Read';
insert into challenge_requirements(challenge_id,label,habit_id,target) select c.id,'Read',h.id,40 from challenges c,habits h where h.name='Read';`);
await check("08:02", 1);
await check("08:05", 1);
await sql("update habits set workout_activities='{run}' where name='Read'");
await check("08:05", 0);
await check("18:00", 0);
await sql(
  `update habits set frequency='weekly',target=140,workout_activities=null,reminders=reminders||'{"pace":true,"extra":"16:00"}' where name='Read';`,
);
await check("16:00", 1);
await sql("update habit_logs set value=45");
await check("16:00", 0);
await sql("update habits set snooze_until='2026-06-02 09:25-04' where name='Read'");
await check("09:15", 0);
await check("09:25", 1);
await sql("update profiles set preferences=jsonb_set(preferences,'{notifications,enabled}','false')");
await check("09:25", 0);
await db.close();
