import test from "node:test";
import assert from "node:assert/strict";
import {macroStatus} from "../lib/nutrition.ts";

test("carbs and fat report the excess while protein stays positive",()=>{
  assert.deepEqual(macroStatus("carbs",225,200),{over:true,text:"25 g over"});
  assert.deepEqual(macroStatus("fat",70.3,70),{over:true,text:"0.3 g over"});
  assert.deepEqual(macroStatus("protein",185,170),{over:false,text:"Goal met"});
  assert.equal(macroStatus("fat",58,70).text,"12 g left");
  assert.equal(macroStatus("carbs",200,200).text,"Goal met");
});
