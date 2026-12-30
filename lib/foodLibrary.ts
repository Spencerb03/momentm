import type { Ingredient, Recipe, Facts, Food, FoodInput, Meal } from "./nutrition";

export type LibraryFood = Facts & { ingredients?: Ingredient[] | null; barcode: string | null };
export type PastMeal = { date: string; meal: Meal; items: Food[] };

function searchText(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function foodKey(food: LibraryFood) {
  return food.barcode || JSON.stringify([searchText(food.name), searchText(food.serving)]);
}

// The most recent log determines ordering. Saved barcode corrections take
// precedence over historical label values, even after a log was deleted.
export function libraryFoods(foods: Food[], saved: LibraryFood[], search: string) {
  const result = new Map<string, LibraryFood>();
  for (const food of foods) {
    if (food.ingredients) continue;
    const key = foodKey(food);
    result.delete(key);
    result.set(key, food);
  }
  const recent = [...result.keys()].reverse();
  for (const food of saved) {
    const key = foodKey(food);
    if (!result.has(key)) recent.push(key);
    result.set(key, food);
  }
  const words = searchText(search).split(" ");
  return recent.map(key => result.get(key)!).filter(food => {
    const text = searchText([food.name, food.barcode, food.serving].join(" "));
    return words.every(word => text.includes(word));
  });
}

export function pastMeals(foods: Food[], date: string, category: Meal | "All") {
  const groups = new Map<string, PastMeal>();
  for (const item of foods) {
    if (item.log_date >= date || (category !== "All" && item.meal !== category)) continue;
    const key = item.log_date + item.meal;
    const group = groups.get(key) ?? { date: item.log_date, meal: item.meal, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date));
}

// Never send the original row ID, owner or creation time on a new insert.
export function copyFood(food: LibraryFood, date: string, meal: Meal, servings = 1): FoodInput {
  const { name, barcode, serving, calories, protein, fat, carbs,
    sodium_mg, fiber, sugars, saturated_fat, added_sugars } = food;
  return { ...(food.ingredients ? { ingredients:food.ingredients } : {}), name, barcode, serving, calories, protein, fat, carbs, log_date: date, meal, servings,
    sodium_mg: sodium_mg ?? null, fiber: fiber ?? null, sugars: sugars ?? null,
    saturated_fat: saturated_fat ?? null, added_sugars: added_sugars ?? null };
}

export type SavedMeal = {
  recipe?: Recipe | null;
  id: string;
  name: string;
  meal: Meal;
  items: (LibraryFood & { servings: number })[];
  pinned: boolean;
  last_used: string;
};

export function mealGroups(list: SavedMeal[]) {
  const sorted = [...list].sort((a,b) => Date.parse(b.last_used) - Date.parse(a.last_used));
  return [
    { label: "Pinned", rows: sorted.filter(m => m.pinned) },
    { label: "Recent", rows: sorted.filter(m => !m.pinned) },
  ];
}

export function mealSnapshot(items: FoodInput[]): SavedMeal["items"] {
  return items.map(item => {
    const copy = copyFood(item, item.log_date, item.meal, item.servings);
    // Templates keep their own nutrition facts and never overwrite scanned labels.
    const { name, serving, servings, calories, protein, carbs, fat, sodium_mg, sugars, fiber, saturated_fat, added_sugars } = copy;
    return { ...(copy.ingredients ? {ingredients:copy.ingredients} : {}), name, serving, servings, calories, protein, carbs, fat, sodium_mg, sugars, fiber, saturated_fat, added_sugars, barcode: null };
  });
}
