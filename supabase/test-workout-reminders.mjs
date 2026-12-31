import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const read = (name) => fs.readFileSync("supabase/" + name + ".sql", "utf8");
const sql = async (q) => {
  try {
    return await db.exec(q);
  } catch (e) {
    console.log(e.message, e.detail, e.where, q.slice(Math.max(0, +e.position - 70), +e.position + 120));
    process.exit(1);
  }
};
await sql(`create schema auth;create role anon;create role authenticated;create role service_role;
create table auth.users(id uuid primary key); insert into auth.users values('00000000-0000-0000-0000-000000000001');
create function auth.uid() returns uuid language sql as 'select id from auth.users limit 1';`);
await sql(read("schema"));
const base = read("push-dev");
await sql(base.slice(base.indexOf("create schema momentm_push"), base.indexOf("-- Account access")));
await sql(read("workout-reminders-dev").split("select cron.schedule")[0] + "commit;");
await sql(`insert into public.profiles(preferences,display_name) values('{"notifications":{"enabled":true,"zone":"America/New_York","tone":"Personalized & encouraging","leads":[60,15],"overview":"07:00","late":30,"challengeWorkout":"19:00","rules":{"workouts":{"enabled":true,"active":[true,true,true,true,true,true,true]}}}}','Sam');
insert into momentm_push.devices(owner,endpoint,keys,label,enrolled) values(auth.uid(),'https://web.push.apple.com/test',jsonb_build_object('auth',repeat('A',22),'p256dh',repeat('B',87)),'test','2020-01-01');
insert into planned_workouts(activity,weekdays,start_date,start_time,duration_minutes,distance,distance_unit) values('run','{0,1,2,3,4,5,6}','2025-01-01','12:00',30,3,'mi');`);
const check = async (t, n) => {
  let rows = (await sql("select payload from momentm_push.scheduled('2026-06-02 " + t + "-04')"))[0].rows;
  console.log(
    t,
    rows.map((x) => x.payload.title),
  );
  assert.equal(rows.length, n);
  return rows[0]?.payload;
};
await check("07:00", 1);
assert.match((await check("11:00", 1)).body, /3 mi/);
await check("11:45", 1);
await check("12:00", 0);
await check("13:00", 1);
await sql(
  "select public.set_workout_occurrence(id,'2026-06-02','reminder','{\"leads\":[5,0]}') from planned_workouts",
);
await check("11:45", 0);
await check("11:55", 1);
await check("12:00", 1);
await sql("select public.set_workout_occurrence(id,'2026-06-02','start',null) from planned_workouts");
await check("11:55", 0);
await sql(
  "update planned_workouts set started_dates='{}',reminder_dates='{}';insert into planned_workout_skips(plan_id,skip_date) select id,'2026-06-02' from planned_workouts",
);
await check("11:00", 0);
await sql(
  "delete from planned_workout_skips;insert into workouts(workout_date,activity,duration_minutes) values('2026-06-02','run',30)",
);
await check("11:00", 0);
await sql("update planned_workouts set start_time='00:10'");
await check("23:55", 1);
await sql("update planned_workouts set start_time=null");
await check("07:00", 0);
await sql(
  "insert into schedule_events(title,start_time,event_date,reminder) values('Study','10:30','2026-06-02','{\"leads\":[30]}')",
);
await check("10:00", 1);
await sql(
  "insert into challenges(name,length_days,mode,start_date) values('Test',20,'flexible','2026-06-01');insert into challenge_requirements(challenge_id,label) select id,'One workout' from challenges",
);
await check("19:00", 1);
await sql(
  "insert into challenge_checks(requirement_id,check_date) select id,'2026-06-02' from challenge_requirements",
);
await check("19:00", 0);
await sql("select momentm_push.queue_schedule()");
await sql(`create schema vault;create view vault.decrypted_secrets as select 'momentm_vapid_v1' name,'{}' decrypted_secret;
update schedule_events set event_date=(now() at time zone 'America/New_York')::date,start_time=date_trunc('minute',now() at time zone 'America/New_York')::time,reminder='{"leads":[0]}';
select momentm_push.queue_schedule();select momentm_push.queue_schedule();`);
assert.equal((await sql("select * from momentm_push.jobs"))[0].rows.length, 1);
const claim = async () =>
  (
    await sql(
      "update momentm_push.sender set ticket=gen_random_uuid(),requested=now(); select public.momentm_claim(ticket,'{}')->'jobs' jobs from momentm_push.sender",
    )
  )[1].rows[0].jobs;
await sql("update schedule_events set reminder='{\"leads\":[]}'");
assert.equal((await claim()).length, 0);
await sql("update schedule_events set reminder='{\"leads\":[0]}'");
assert.equal((await claim())[0].payload.title, "Study");
assert.equal((await claim()).length, 0);
console.log("Claim, cancellation and deduplication passed");
export {db,sql,read,check};
