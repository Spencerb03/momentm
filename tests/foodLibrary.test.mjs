import test from "node:test";
import assert from "node:assert/strict";
import { copyFood, libraryFoods, pastMeals, mealSnapshot, mealGroups } from "../lib/foodLibrary.ts";
import { totals } from "../lib/nutrition.ts";

const today = "2026-12-29";
const egg = {
  id: "first", user_id: "account", log_date: "2026-12-28", meal: "Breakfast",
  name: "Egg", barcode: "12345678", serving: "1 egg", servings: 3,
  calories: 70, protein: 6, carbs: 0, fat: 5,
};
const banana = { ...egg, id: "second", meal: "Snacks", name: "Banana", serving: "1 banana",
  barcode: null, servings: 1, calories: 105 };

test("search returns a single latest label and includes never-logged scans", () => {
  const saved = [{ ...egg, calories: 75 }, { ...egg, name: "Toast", barcode: "87654321" }];
  const foods = [egg, { ...egg }, banana, { ...banana, name: "BANANA" }];
  assert.equal(libraryFoods(foods, saved, "").length, 3);
  assert.equal(libraryFoods(foods, saved, "EGG 1234")[0].calories, 75);
  assert.equal(libraryFoods(foods, saved, "toast")[0].barcode, "87654321");
  assert.equal(libraryFoods(foods, saved, "banana").length, 1);
});

test("copy yesterday's breakfast, change three eggs to four and add a banana", () => {
  const foods = [egg, banana, { ...egg, log_date: today }, { ...egg, log_date: "2026-12-21" }];
  const history = pastMeals(foods, today, "Breakfast");
  assert.equal(history.length, 2);
  assert.deepEqual(history[0].items, [egg]);
  const draft = history[0].items.map(f => copyFood(f, today, "Breakfast", f.servings));
  assert.equal(draft[0].servings, 3);
  draft[0].servings = 4;
  draft.push(copyFood(banana, today, "Breakfast"));
  assert.equal(totals(draft).calories, 385);
  assert.ok(draft.every(f => !("id" in f) && !("user_id" in f) && f.log_date === today && f.meal === "Breakfast"));
  assert.equal(egg.servings, 3);
  assert.equal(banana.meal, "Snacks");
  assert.equal(pastMeals(foods, today, "All").length, 3);
});

test("saved meal snapshots can be adjusted for a different meal without changing the original", () => {
  const saved = mealSnapshot([egg]);
  for (const key of ["id", "user_id", "log_date", "meal"]) assert.ok(!(key in saved[0]));
  assert.equal(saved[0].barcode, null);
  const draft = saved.map(f => copyFood(f, today, "Dinner", f.servings));
  draft[0].servings = 4;
  assert.equal(draft[0].meal, "Dinner");
  assert.equal(totals(draft).calories, 280);
  assert.equal(totals(saved).calories, 210);
  assert.equal(egg.servings, 3);
});

test("favorites stay above recent meals and never appear twice", () => {
  const rows = [1,2,3].map(id => ({id, pinned:id === 1, last_used:"2026-12-0"+id}));
  assert.deepEqual(mealGroups(rows).map(g=>g.rows.map(r=>r.id)), [[1],[3,2]]);
});
