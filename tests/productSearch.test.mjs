import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { brandSearch, menuSearch } from "../lib/productSearch.ts";
import { servingBasis } from "../lib/nutrition.ts";

const menus = JSON.parse(readFileSync(new URL("../public/menus-2026.json", import.meta.url)));
const brands = gunzipSync(readFileSync(new URL("../data/brands-2026.tsv.gz", import.meta.url)))
  .toString().trimEnd().split("\n");

test("restaurant items use a menu serving and retain source quality", () => {
  const bigMac = menuSearch(menus, "mcdonalds big mac")[0];
  assert.equal(bigMac.food.calories, 580);
  assert.equal(bigMac.verified, false);
  assert.equal(bigMac.food.serving, "1 serving");
  assert.equal(menuSearch(menus, "Taco Bell crunchwrap")[0].food.calories, 530);
  assert.ok(menuSearch(menus, "Chipotle").some(row => row.verified));
  assert.equal(menuSearch(menus, "!!!").length, 0);
});

test("branded search recognizes Costco and punctuation and pages without duplicates", () => {
  const first = brandSearch(brands, "Costco", 0, 12);
  const second = brandSearch(brands, "Costco", 12, 12);
  assert.ok(first.more);
  assert.ok(first.items.some(item => /kirkland/i.test(item.food.name)));
  assert.equal(new Set([...first.items, ...second.items].map(item => item.fdcId)).size, 24);
  const trader = brandSearch(brands, "Trader Joe’s", 0, 12);
  assert.deepEqual(trader, brandSearch(brands, "trader joes", 0, 12));
  assert.equal(trader.items.length, 12);
  for (const {food} of trader.items) {
    assert.ok(["g","ml"].includes(servingBasis(food.serving).unit));
    assert.equal(food.barcode, null);
    assert.ok(Number.isFinite(food.protein));
  }
});
