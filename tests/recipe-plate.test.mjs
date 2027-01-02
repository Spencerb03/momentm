import test from "node:test";
import assert from "node:assert/strict";
import {recipePlate} from "../lib/nutrition.ts";
import {quantity} from "../lib/foodQuantity.ts";

const base={name:"Base",serving:"1 cup",servings:4,calories:100,protein:10,carbs:12,fat:1,sodium_mg:20};
const items=[base,{...base,name:"Topping",servings:2,calories:40}];
const plate=(portion,edits)=>recipePlate(items,{yieldCount:2,grams:null},"Bowl",portion,edits);

test("edited toppings stay fixed and untouched amounts scale",()=>{
  const edits={1:quantity("1/2")};
  assert.equal(plate(1,edits).calories,220);
  const larger=plate(quantity("1 1/2"),edits);
  assert.equal(larger.calories,320);
  assert.equal(larger.protein,35);
  assert.equal(larger.sodium_mg,70);
  assert.deepEqual(larger.ingredients.map(i=>i.servings),[3,0.5]);
  assert.deepEqual(items.map(i=>i.servings),[4,2]);
});
test("skip excludes topping and invalid or empty plates cannot log",()=>{
  assert.equal(plate(1,{1:0}).calories,200);
  assert.equal(plate(1,{1:0}).ingredients.length,1);
  for(const edits of [{0:0,1:0},{1:-1},{1:NaN}])assert.equal(plate(1,edits),null);
});
