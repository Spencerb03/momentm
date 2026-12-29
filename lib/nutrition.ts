export const macros = [
  { key: "protein", label: "Protein", caloriesPerGram: 4 },
  { key: "carbs", label: "Carbs", caloriesPerGram: 4 },
  { key: "fat", label: "Fat", caloriesPerGram: 9 },
] as const;

// Extra label values are optional. A missing value differs from a reported zero.
export const extraFacts = [
  { key: "sodium_mg", label: "Sodium", unit: "mg", source: "sodium" },
  { key: "sugars", label: "Total sugars", unit: "g", source: "sugars" },
  { key: "fiber", label: "Fiber", unit: "g", source: "fiber" },
  { key: "saturated_fat", label: "Saturated fat", unit: "g", source: "saturated-fat" },
  { key: "added_sugars", label: "Added sugars", unit: "g", source: "added-sugars" },
] as const;

export type ExtraKey = (typeof extraFacts)[number]["key"];
export type ExtraFacts = Partial<Record<ExtraKey, number | null>>;

export type Macro = (typeof macros)[number]["key"];
export type Nutrients = Record<Macro, number>;
export type NutritionTotals = Nutrients & { calories: number };

export const meals = ["Breakfast", "Lunch", "Dinner", "Snacks"] as const;
export type Meal = typeof meals[number];
export type Goal = NutritionTotals & { effective_date: string };
export type Facts = NutritionTotals & ExtraFacts & { name: string; serving: string };
export type FoodInput = Facts & { meal: Meal; log_date: string; barcode: string | null; servings: number };
export type Food = FoodInput & { id: string };

export function totals(items: FoodInput[]): NutritionTotals {
  const result = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  for (const item of items) {
    for (const key of ["calories", "protein", "carbs", "fat"] as const) {
      result[key] += item[key] * item.servings;
    }
  }
  return result;
}

export function extraTotal(items: FoodInput[], key: ExtraKey) {
  let total = 0;
  let known = 0;
  for (const item of items) {
    const value = item[key];
    if (value == null) continue;
    total += value * item.servings;
    known++;
  }
  return { total: known ? total : null, partial: known > 0 && known < items.length };
}

export function goalOn(goals: Goal[], date: string) {
  return goals.reduce<Goal | undefined>((best, goal) =>
    goal.effective_date <= date && (!best || goal.effective_date > best.effective_date)
      ? goal : best, undefined);
}

export function normalizeBarcode(raw: string) {
  const code = raw.replace(/[\s-]/g, "");
  return /^0\d{12}$/.test(code) ? code.slice(1) : code;
}

// Inclusive local clock minutes. Snacks fills every gap and overnight.
export function mealAt(time: Date): Meal {
  const minute = time.getHours() * 60 + time.getMinutes();
  if (minute >= 5 * 60 && minute < 11 * 60 + 30) return "Breakfast";
  if (minute >= 11 * 60 + 30 && minute <= 15 * 60 + 30) return "Lunch";
  if (minute >= 17 * 60 + 30 && minute <= 22 * 60) return "Dinner";
  return "Snacks";
}
