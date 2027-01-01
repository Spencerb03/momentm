import test from "node:test";
import assert from "node:assert/strict";
import { categories,cleanAlerts,previewText } from "../lib/notifications.ts";

test("setup is opt-in with 10 categories, unread badges and encouraging copy",()=>{
  const a=cleanAlerts(null);
  assert.equal(Object.keys(a.rules).length,10);
  assert.equal(a.setup,false);
  assert.equal(a.tone,"Encouraging");
  assert.equal(a.badge,"Unread notifications");
  assert.ok(Object.values(a.rules).every(r=>!r.enabled));
  assert.ok(a.rules.workouts.important);
  assert.deepEqual(a.leads,[60,15]);
});
test("pausing preserves independent schedules and overrides through a storage roundtrip",()=>{
  const a=cleanAlerts({});
  a.rules.review.enabled=true;
  a.rules.review.mode="Custom by day";
  a.rules.review.times[2]="20:45";
  a.rules.review.active[6]=false;
  a.rules.review.tone="Minimal";
  a.enabled=false;
  assert.deepEqual(cleanAlerts(JSON.parse(JSON.stringify(a))),a);
  assert.equal(a.rules.morning.times[2],"07:00");
});
test("personal encouragement uses the profile name and respects category overrides",()=>{
  const a=cleanAlerts({tone:"Personalized & encouraging",leads:[30]});
  assert.equal(previewText(categories[0],a,"Sam Smith"),"You’ve got this, Sam! Your run starts in 30 minutes.");
  assert.equal(previewText(categories[0],a,null),"You’ve got this! Your run starts in 30 minutes.");
  a.rules.workouts.tone="Minimal";
  assert.equal(previewText(categories[0],a,"Sam"),"Run · 30 min");
});
test("invalid schedules and limits fall back safely",()=>{
  const a=cleanAlerts({rules:{review:{times:["25:99"]}},leads:[-5],limit:999});
  assert.equal(a.rules.review.times[0],"21:00");
  assert.deepEqual(a.leads,[60,15]);
  assert.equal(a.limit,8);
});

test("workout defaults, event timing and per-activity opt-outs stay independent",()=>{
 const a=cleanAlerts({zone:"America/Denver",overview:"06:15",challengeWorkout:"19:00",late:30,
 byActivity:{run:{leads:[],late:45},swim:{leads:[0,30,60,30,999],late:60}},eventTiming:{leads:[5]}});
 assert.deepEqual(a.leads,[60,15]);
 assert.deepEqual(a.byActivity.run,{leads:[],late:0});
 assert.deepEqual(a.byActivity.swim,{leads:[60,30,0],late:60});
 assert.equal(a.byActivity.walk,null);
 assert.deepEqual(a.eventTiming.leads,[5]);
 assert.deepEqual(cleanAlerts(JSON.parse(JSON.stringify(a))),a);
 assert.equal(cleanAlerts({overview:"25:00"}).overview,"");
});

test("draft reminders opt in independently and preserve timed workout preferences",()=>{
  const defaults=cleanAlerts({});
  assert.equal(defaults.draftTime,"21:00");
  assert.equal(defaults.timerDelay,120);
  assert.ok(Object.values(defaults.draftReminders).every(r=>!r.enabled && r.delay===0));
  const a=cleanAlerts({timerDelay:0,draftTime:"19:15",draftReminders:{
    recipe:{enabled:true,delay:5},journal:{enabled:true,delay:0},habit:{enabled:false,delay:30}
  }});
  assert.equal(a.rules.drafts.enabled,true);
  assert.equal(a.timerDelay,0);
  assert.equal(a.draftReminders.recipe.delay,5);
  assert.equal(a.draftReminders.journal.delay,0);
  assert.deepEqual(cleanAlerts(JSON.parse(JSON.stringify(a))),a);
  assert.equal(cleanAlerts({...a,draftReminders:{}}).rules.drafts,undefined);
});
