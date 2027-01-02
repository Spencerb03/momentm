import assert from "node:assert/strict";
import test from "node:test";
import {workoutRecords} from "../lib/workoutRecords.ts";
const run={id:"a",workout_date:"2025-04-01",activity:"run",duration_minutes:46,distance:10,distance_unit:"km"};
const records=(rows,manual=[],year="")=>workoutRecords(rows,{},manual,year,"2026-01-01",{distance_unit:"km",pool_unit:"yd",weight_unit:"lb"});
test("only timed event distances qualify and manual results honor the year",()=>{
  const r=records([run]).get("Running");
  assert.equal(r.get("Fastest 10K").value,2760);
  assert(!r.has("Fastest 5K"));
  const old=[{event:"Running|Fastest 10K",value:2601,unit:"s",achieved:"2010-01-01"}];
  assert.equal(records([run],old).get("Running").get("Fastest 10K").value,2601);
  assert.equal(records([run],old,"2025").get("Running").get("Fastest 10K").value,2760);
});
test("sets aggregate within a workout and across a week with compatible units",()=>{
  const lift={...run,activity:"strength",distance:null,completed_sets:[
    {name:"Squat",sets:3,reps:10,weight:100,unit:"lb"},
    {name:"squat",sets:2,reps:10,weight:45.359237,unit:"kg"}]};
  const g=records([lift,{...lift,id:"b"}]);
  assert.equal(g.get("Exercise · squat").get("Workout volume").value,5000);
  assert.equal(g.get("Strength training").get("Weekly volume").value,10000);
  assert.equal(g.get("Strength training").get("Workout reps").value,50);
});
