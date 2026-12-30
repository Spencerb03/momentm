"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Editor from "@/app/nutrition/Editor";
import { useNutrition } from "@/components/NutritionProvider";
import { toDateKey } from "@/lib/dates";
import { goalOn, mealAt, totals, type Meal } from "@/lib/nutrition";

export default function QuickMeal({ date }: { date: string }) {
  const { foods, goals, status } = useNutrition();
  const [now, setNow] = useState(() => new Date());
  const [editing, setEditing] = useState<Meal | null>(null);

  useEffect(() => {
    let timer: number;
    function sync() {
      window.clearTimeout(timer);
      setNow(new Date());
      timer = window.setTimeout(sync, 60_000 - Date.now() % 60_000);
    }
    timer = window.setTimeout(sync, 60_000 - Date.now() % 60_000);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pageshow", sync);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pageshow", sync);
    };
  }, []);

  // Keep an open entry tied to the meal selected, even across a cutoff.
  if (date !== toDateKey(now) && !editing) return null;
  const meal = editing ?? mealAt(now);
  const daily = foods.filter(f => f.log_date === date);
  const entries = daily.filter(f => f.meal === meal);
  const target = goalOn(goals, date);
  const eaten = Math.round(totals(daily).calories);
  const calories = Math.round(totals(entries).calories);

  return (
    <section className="card quick-meal" aria-label="Quick food log">
      <div>
        <h2>{meal}</h2>
        <Link className="link-button small" href={`/nutrition?date=${date}`}>
          {entries.length > 0 && `${calories} cal · `}View food log
        </Link>
      </div>
      <button type="button" className="btn btn-primary" onClick={() => setEditing(meal)}>
        Log food
      </button>
      {!status && <p className="small">
        <strong>Today</strong> · {eaten.toLocaleString()}{target && ` / ${target.calories.toLocaleString()}`} cal
        {target ? <span className="muted"> · {Math.abs(target.calories - eaten).toLocaleString()} {eaten > target.calories ? "over" : "left"}</span>
          : <> · <Link className="link-button" href="/nutrition?edit=goals">Set goals</Link></>}
      </p>}
      {editing && <Editor edit={{ meal: editing }} date={date} close={() => setEditing(null)} />}
      {status && !status.startsWith("Loading") && <p className="small error-text">{status}</p>}
    </section>
  );
}
