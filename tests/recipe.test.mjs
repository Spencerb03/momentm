import {test} from "node:test";
import assert from "node:assert/strict";
import {recipeServing, totals, servingBasis} from "../lib/nutrition.ts";
import {copyFood} from "../lib/foodLibrary.ts";
import {planLabel,activityInfo} from "../lib/workouts.ts";

test("recipe logs scale from 300 g to 400 g and keep an independent snapshot",()=>{
  const batch = [{name:"Beans",serving:"100 g",servings:8,protein:8,carbs:20,fat:1,calories:120,sodium_mg:100},
    {name:"Tomato",serving:"100 g",servings:4,protein:1,carbs:4,fat:0,calories:30}];
  const recipe = recipeServing(batch,{yieldCount:4,grams:300},"Chili");
  assert.equal(recipe.calories,270);
  assert.equal(recipe.sodium_mg,null);
  const portion=copyFood({...recipe,barcode:null},"2026-12-30","Lunch",400/servingBasis(recipe.serving).size);
  batch[0].name="Changed";
  assert.equal(totals([portion]).calories,360);
  assert.equal(portion.ingredients[0].name,"Beans");
  assert.equal(portion.ingredients[0].servings,2);
  assert.equal(recipeServing(batch,{yieldCount:2,grams:null},"Soup").serving,"1 serving");
  assert.throws(()=>recipeServing(batch,{yieldCount:0,grams:null},"Soup"));
});

test("plan names change without renaming activities",()=>{
  for(const [activity,label] of [["swim","Swimming"],["strength","Strength training"],["cycle","Cycling"],["walk","Walk"],["run","Run"]]){
    assert.equal(planLabel({activity}),label);
  }
  assert.equal(planLabel({activity:"cycle",setting:"outdoor"}),"Bike ride");
  assert.equal(planLabel({activity:"cycle",setting:"indoor"}),"Cycling");
  assert.equal(activityInfo("cycle").label,"Cycle");
});
