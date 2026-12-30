"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { addDays, todayKey } from "@/lib/dates";
import { insertMeal, loadNutrition, saveFood, saveGoal, deleteFood } from "@/lib/data/nutrition";
import type { Food, FoodInput, Goal, Meal } from "@/lib/nutrition";
import { useAuth } from "./auth/AuthProvider";

function useLog() {
  const [foods, setFoods] = useState<Food[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [status, setStatus] = useState("Loading nutrition…");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    loadNutrition().then(data => {
      if (!active) return;
      setFoods(data.foods);
      setGoals(data.goals);
      setStatus("");
    }).catch((err: Error) => {
      if (active) setStatus(err.message.includes("schema cache")
        ? "Nutrition needs the latest database update." : err.message);
    });
    return () => { active = false; };
  }, [revision]);

  const days = new Map<string, Set<Meal>>();
  for (const food of foods) {
    if (!days.has(food.log_date)) days.set(food.log_date, new Set());
    days.get(food.log_date)!.add(food.meal);
  }
  const count = (date: string) => days.get(date)?.size ?? 0;
  const qualifies = (date: string) => count(date) >= 2;
  const today = todayKey();
  const last = qualifies(today) ? today : addDays(today, -1);
  let streak = 0;
  while (qualifies(addDays(last, -streak))) streak++;

  async function log(input: FoodInput, id?: string) {
    const saved = await saveFood(input, id);
    setFoods(old => id ? old.map(f => f.id === id ? saved : f) : [...old, saved]);
  }
  async function logMeal(items: FoodInput[]) {
    const saved = await insertMeal(items);
    setFoods(old => [...old, ...saved]);
  }
  async function remove(id: string) {
    await deleteFood(id);
    setFoods(old => old.filter(f => f.id !== id));
  }
  async function setTarget(target: Goal) {
    await saveGoal(target);
    setGoals(old => [...old.filter(g => g.effective_date !== target.effective_date), target]);
  }
  function refresh() {
    setStatus("Loading nutrition…");
    setRevision(n => n + 1);
  }
  return { foods, goals, count, qualifies, streak, log, logMeal, remove, setTarget, status, refresh };
}

const Context = createContext<ReturnType<typeof useLog> | null>(null);

function AccountLog({ children }: { children: ReactNode }) {
  const log = useLog();
  return <Context.Provider value={log}>{children}</Context.Provider>;
}

export function NutritionProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  return <AccountLog key={session?.user.id}>{children}</AccountLog>;
}

export function useNutrition() {
  const value = useContext(Context);
  if (!value) throw new Error("Missing NutritionProvider");
  return value;
}
