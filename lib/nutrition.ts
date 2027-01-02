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
export type WeeklyPlan = { mode: "extra" | "average"; days: number[]; bonus: number };
export type Goal = NutritionTotals & { effective_date: string; weekly_plan?: WeeklyPlan | null };
export type Facts = NutritionTotals & ExtraFacts & { name: string; serving: string };
export type FoodInput = Facts & { ingredients?: Ingredient[] | null; meal: Meal; log_date: string; barcode: string | null; servings: number };
export type Food = FoodInput & { id: string };

export function totals(items: (NutritionTotals & { servings: number })[]): NutritionTotals {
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

export function baseGoalOn(goals: Goal[], date: string) {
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

// Use a weight or volume when printed on the label, including "1 piece (24 g)".
// Otherwise scale by a count, or by fractions of one complete label serving.
export function servingBasis(label: string) {
  // Prefer the final weight when the household measure includes another amount.
  const metric = label.match(/\((\d+(?:[.,]\d+)?)\s*(g|ml)\)$/i) ?? label.match(/(?:^|[\s(=])(\d+(?:[.,]\d+)?)\s*(g|grams?|ml|millilit(?:er|re)s?)\b/i);
  if (metric) {
    const size = Number(metric[1].replace(",", "."));
    const unit = /100\s*g\s*\/\s*100\s*ml/i.test(label) ? "g or ml" :
      metric[2].toLowerCase().startsWith("g") ? "g" : "ml";
    if (size > 0) return { size, unit };
  }
  const count = label.trim().match(/^(\d+(?:\.\d+)?)\s*([a-z]+(?:\s+oz)?)$/i);
  if (count && Number(count[1]) > 0) return { size: Number(count[1]), unit: count[2] };
  return { size: 1, unit: "label serving" };
}

export function portionMultiplier(size: number, count: number, basis: number) {
  return size > 0 && count > 0 ? (size / basis) * count : 0;
}

export type Recipe = {
  scaling?: {base:number;linked:boolean}[];
  yieldCount: number;
  batchGrams?: number | null;
  grams: number | null; // weight of one serving
  instructions?: string;
  notes?: string;
  prep?: number;
  cook?: number;
  photo?: string;
};
export type Ingredient = { name: string; serving: string; servings: number };

export function recipeServing(items: FoodInput[], recipe: Recipe, name: string): Facts & { ingredients: Ingredient[] } {
  const count = recipe.yieldCount;
  if (!Number.isFinite(count) || count <= 0) throw new Error("Enter how many servings the recipe makes.");
  const sum = totals(items);
  const extras: ExtraFacts = {};
  for (const {key} of extraFacts) {
    const {total,partial} = extraTotal(items,key);
    extras[key] = partial || total == null ? null : total/count;
  }
  return {
    name, serving: recipe.grams ? `1 serving (${recipe.grams} g)` : "1 serving",
    calories:sum.calories/count, protein:sum.protein/count, carbs:sum.carbs/count, fat:sum.fat/count,
    ...extras,
    ingredients: items.map(item => ({name:item.name, serving:item.serving, servings:item.servings/count})),
  };
}

// Indexed by local weekday (Sunday = 0). Allocate indivisible calories once, deterministically.
export function calorieSchedule(base: number, plan?: WeeklyPlan | null) {
  const days = Array.from({length:7}, (_,i) => i);
  if (!plan?.days.length) return days.map(() => base);
  const regular = days.filter(i=>!plan.days.includes(i));
  const offset = plan.mode === "average" ? (7-regular.length)*plan.bonus : 0;
  return days.map(i=>{
    const index = regular.indexOf(i);
    if (index < 0) return base + plan.bonus;
    return base - Math.floor(offset/regular.length) - Number(index < offset%regular.length);
  });
}

export function goalOn(goals: Goal[], date: string) {
  const goal = baseGoalOn(goals,date);
  if (!goal?.weekly_plan) return goal;
  const weekday = new Date(date+"T12:00:00").getDay();
  return {...goal, calories:calorieSchedule(goal.calories,goal.weekly_plan)[weekday]};
}

export const chartMetrics = [
  {key:"calories",label:"Calories",unit:"cal"},
  ...macros.map(m => ({...m,unit:"g"})),
  ...extraFacts,
] as const;
export type Metric = typeof chartMetrics[number]["key"];

export function weekNutrition(foods: Food[], goals: Goal[], dates: string[], key: Metric) {
  const grouped = new Map(dates.map(date=>[date, [] as Food[]]));
  for (const food of foods) grouped.get(food.log_date)?.push(food);
  const days = dates.map(date=>{
    const items = grouped.get(date)!;
    const sum = totals(items);
    const goal = goalOn(goals,date);
    const main = key === "calories" || key === "protein" || key === "carbs" || key === "fat";
    const {total,partial} = main ? {total:items.length ? sum[key] : null, partial:false} : extraTotal(items,key);
    return {date,items,sum,goal,value:total,partial,target:main ? goal?.[key] : undefined};
  });
  const known = days.filter(d=>d.value != null);
  const compared = known.filter(d=>d.target != null);
  const targeted = days.filter(d=>d.goal);
  const total = known.reduce((s,d)=>s+d.value!,0);
  const budget = targeted.reduce((s,d)=>s+d.goal!.calories,0);
  const used = targeted.reduce((s,d)=>s+d.sum.calories,0);
  return {days,total,logged:known.length,average:known.length ? total/known.length : null,
    difference:compared.length ? compared.reduce((s,d)=>s+d.value!-d.target!,0)/compared.length : null,
    within:compared.filter(d=>d.value! <= d.target!).length, compared:compared.length,
    budget,used,targetDays:targeted.length, partial:known.some(d=>d.partial)};
}

// Overrides are absolute amounts on this plate, never changes to the saved batch.
export function recipePlate(items:FoodInput[],recipe:Recipe,name:string,portion:number,overrides:Record<number,number>){
  const adjusted=items.map((item,index)=>({...item,servings:overrides[index]??item.servings*portion/recipe.yieldCount}));
  if(!(portion>0) || !Number.isFinite(portion) || adjusted.some(f=>!Number.isFinite(f.servings)||f.servings<0))return null;
  const included=adjusted.filter(f=>f.servings>0);
  if(!included.length)return null;
  const facts=recipeServing(included,{yieldCount:1,grams:null},name);
  return {...facts,serving:"1 adjusted portion"};
}

export function macroStatus(key:typeof macros[number]["key"],value:number,goal:number){
  const delta=Math.round((value-goal)*10)/10;
  const over=delta>0 && key!=="protein";
  const text=over?`${delta} g over`:delta<0?`${-delta} g left`:"Goal met";
  return {over,text};
}
