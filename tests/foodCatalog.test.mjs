import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { catalogFacts, indexCatalog, searchCatalog } from "../lib/foodCatalog.ts";
import { servingBasis } from "../lib/nutrition.ts";

const records = JSON.parse(readFileSync(new URL("../public/usda-sr-2018.json", import.meta.url)));
const index = indexCatalog(records);

test("plain foods rank above processed variants", () => {
  for (const [query, expected] of [["BANANA", 173944], ["bananas", 173944], ["apple", 171688],
    ["eggs", 171287], ["salmon", 175168], ["chicken breast", 171477], ["rice", 168878]]) {
    assert.equal(searchCatalog(index, query)[0][0], expected, query);
  }
  assert.equal(searchCatalog(index, "notarealfood").length, 0);
});

test("banana portion choices rescale nutrients without inventing missing data", () => {
  const banana = searchCatalog(index, "banana")[0];
  const medium = catalogFacts(banana);
  assert.equal(medium.serving, "1 medium banana (118 g)");
  assert.equal(medium.calories, 105.02);
  assert.equal(medium.added_sugars, null);
  assert.equal(medium.sodium_mg, 1.18);
  assert.equal(catalogFacts(banana, banana[3].length).calories, 89);
  assert.equal(catalogFacts(banana, banana[3].findIndex(([name]) => name === "1 large banana")).calories, 121.04);
});

test("every catalog portion uses its USDA gram weight", () => {
  for (const food of records) {
    for (const [i, [, grams]] of food[3].entries()) {
      const facts = catalogFacts(food, i);
      assert.equal(servingBasis(facts.serving).size, grams, facts.serving);
      assert.ok(Number.isFinite(facts.calories));
    }
  }
});
