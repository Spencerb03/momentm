import test from "node:test";
import assert from "node:assert/strict";
import { copyFood, libraryFoods, pastMeals } from "../lib/foodLibrary.ts";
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
