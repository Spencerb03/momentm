import test from "node:test";
import assert from "node:assert/strict";
import { waterGoal, waterPace, waterHabit, mlPerUnit, waterDefaults } from "../lib/water.ts";

test("challenge takes priority unless separate goals are enabled",()=>{
  assert.equal(waterGoal(100,128),128);
  assert.equal(waterGoal(100,128,true),100);
  assert.equal(waterGoal(100),100);
});

test("pace starts at six, allows a buffer and stops at ten",()=>{
  assert.equal(waterPace(359,0,100).expected,0);
  assert.equal(waterPace(360,0,100).behind,false);
  assert.equal(waterPace(420,0,100).behind,false);
  assert.equal(waterPace(840,40,100).behind,true);
  assert.equal(waterPace(840,41,100).behind,false);
  assert.equal(waterPace(1320,0,100).behind,false);
});

test("only one unambiguous water habit links automatically",()=>{
  const h={id:"a",name:"Drink water",category:"hydration",tracking_type:"numeric",frequency:"daily",goal_direction:"at_least",unit:"oz"};
  const other={...h,id:"b"};
  assert.equal(waterHabit([h]),h);
  assert.equal(waterHabit([h,other]),undefined);
  assert.equal(waterHabit([h,other],"b"),other);
  assert.equal(waterHabit([{...h,archived_at:"2026-12-28"}]),undefined);
  assert.equal(waterHabit([{...h,name:"Coffee"}]),undefined);
});

test("water presets convert into linked habit units",()=>{
  assert.equal(waterDefaults("oz")[1].ml/mlPerUnit("cups"),2);
  assert.equal(mlPerUnit("gallon")/mlPerUnit("oz"),128);
  assert.equal(waterDefaults("L")[0].ml,250);
});
