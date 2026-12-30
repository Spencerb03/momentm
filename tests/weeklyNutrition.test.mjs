import test from "node:test";
import assert from "node:assert/strict";
import { calorieSchedule, goalOn, weekNutrition } from "../lib/nutrition.ts";

const dates=Array.from({length:7},(_,i)=>"2026-12-"+(21+i));
const goal={effective_date:dates[0],calories:2000,protein:100,carbs:220,fat:80};
const plan={mode:"extra",days:[5,6],bonus:500};
const foods=[{...goal,log_date:dates[0],calories:1900,servings:1,sodium_mg:450},
  {...goal,log_date:dates[4],calories:1300,servings:2}];

test("Friday and Saturday boost increases the budget or preserves the weekly average",()=>{
  const goals=[{...goal,weekly_plan:plan}];
  assert.deepEqual(dates.map(date=>goalOn(goals,date).calories),[2000,2000,2000,2000,2500,2500,2000]);
  const week=weekNutrition(foods,goals,dates,"calories");
  assert.equal(week.budget,15000);
  assert.equal(week.used,4500);
  assert.equal(week.average,2250);
  assert.equal(week.difference,0);
  assert.equal(week.within,1);
  assert.equal(week.compared,2);
  assert.equal(week.days[1].value,null);
  const fixed=calorieSchedule(2000,{...plan,mode:"average"});
  assert.deepEqual(fixed,[1800,1800,1800,1800,1800,2500,2500]);
  assert.equal(calorieSchedule(2000,{...plan,mode:"average",bonus:503}).reduce((a,b)=>a+b),14000);
});

test("date-specific targets and absent or incomplete nutrient data",()=>{
  const goals=[goal,{...goal,effective_date:dates[3],calories:2100}];
  assert.equal(weekNutrition(foods,goals,dates,"protein").budget,14400);
  assert.equal(weekNutrition([],goals,dates,"fat").average,null);
  const sodium=weekNutrition([...foods,{...foods[0],sodium_mg:null}],goals,dates,"sodium_mg");
  assert.equal(sodium.average,450);
  assert.equal(sodium.partial,true);
  assert.equal(sodium.logged,1);
  assert.equal(sodium.difference,null);
  const partial=weekNutrition(foods,goals.slice(1),dates,"calories");
  assert.equal(partial.used,2600);
  assert.equal(partial.targetDays,4);
  assert.equal(partial.difference,500);
});
