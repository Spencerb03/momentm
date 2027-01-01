import type { SavedMeal } from "@/lib/foodLibrary";
import { supabase } from "@/lib/supabase";
import type { Facts, Food, FoodInput, Goal } from "@/lib/nutrition";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

export async function loadNutrition() {
  const goals: Goal[] = [];
  const foods: Food[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db().from("nutrition_goals").select("*")
      .order("effective_date").range(offset, offset + 499);
    if (error) throw new Error(error.message);
    goals.push(...data);
    if (data.length < 500) break;
  }
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db().from("food_entries").select("*")
      .order("created_at").order("id").range(offset, offset + 499);
    if (error) throw new Error(error.message);
    foods.push(...data);
    if (data.length < 500) break;
  }
  return { foods, goals };
}

export async function saveGoal(goal: Goal) {
  const { error } = await db().from("nutrition_goals").upsert(goal, { onConflict: "user_id,effective_date" });
  if (error) throw new Error(error.message);
}

export async function saveFood(food: FoodInput, id?: string): Promise<Food> {
  const table = db().from("food_entries");
  const { data, error } = await (id ? table.update(food).eq("id", id) : table.insert(food)).select().single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteFood(id: string) {
  const { error } = await db().from("food_entries").delete().eq("id", id).select("id").single();
  if (error) throw new Error(error.message);
}

export async function lookupFood(code: string) {
  const { data, error } = await db().from("saved_barcodes")
    .select("name,serving,calories,protein,carbs,fat,sodium_mg,sugars,fiber,saturated_fat,added_sugars").eq("barcode", code).maybeSingle();
  if (error) throw new Error(error.message);
  if (data) return { facts: data as Facts, saved: true };
  const response = await fetch("/api/food?code=" + encodeURIComponent(code));
  if (response.status === 404) throw new Error("No match. Enter the facts from the label below.");
  if (!response.ok) throw new Error("Lookup unavailable. Enter the label manually or try again.");
  return { facts: await response.json() as Partial<Facts>, saved: false };
}

export async function listSavedFoods() {
  const foods: (Facts & { barcode: string })[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db().from("saved_barcodes")
      .select("barcode,name,serving,calories,protein,carbs,fat,sodium_mg,sugars,fiber,saturated_fat,added_sugars")
      .order("name").order("barcode").range(offset, offset + 499);
    if (error) throw new Error(error.message);
    foods.push(...data);
    if (data.length < 500) return foods;
  }
}

export async function rememberScan(barcode: string, facts: Partial<Facts>) {
  const { name, serving, calories, protein, carbs, fat } = facts;
  if (!name?.trim() || !serving?.trim() || calories == null || protein == null ||
      carbs == null || fat == null) return false;
  const { error } = await db().from("saved_barcodes").upsert(
    { ...facts, barcode }, { onConflict: "user_id,barcode", ignoreDuplicates: true },
  );
  if (error) throw new Error(error.message);
  return true;
}

export async function insertMeal(items: FoodInput[], batch?:string): Promise<Food[]> {
  // One insert keeps a failed relog from leaving half a meal on the dashboard.
  // Reuse the first row ID on retry. A repeated insert fails atomically.
  const rows = batch ? items.map((item,i)=>({...item,id:i===0?batch:crypto.randomUUID()})) : items;
  const { data, error } = await db().from("food_entries").insert(rows).select();
  if (batch && error?.code==="23505") throw Error("This meal may already be logged. Check your food log before discarding the draft.");
  if (error) throw new Error(error.message);
  return data;
}


export async function fetchMeals(): Promise<SavedMeal[]> {
  const {data,error} = await db().from("saved_meals").select("id,name,meal,items,pinned,last_used,recipe").order("last_used",{ascending:false});
  if (error) throw new Error(error.message);
  return data;
}

export async function writeMeal(change: Pick<SavedMeal,"name"|"meal"|"items"|"recipe"> | {pinned:boolean} | {last_used:string}, id?:string): Promise<SavedMeal> {
  if (!id && !("items" in change)) throw new Error("Choose a saved meal first.");
  const table = db().from("saved_meals");
  const {data,error} = await (id ? table.update(change).eq("id",id) : table.insert<Partial<SavedMeal>>(change))
    .select("id,name,meal,items,pinned,last_used,recipe").single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteMeal(id:string) {
  const {error} = await db().from("saved_meals").delete().eq("id",id).select("id").single();
  if (error) throw new Error(error.message);
}
