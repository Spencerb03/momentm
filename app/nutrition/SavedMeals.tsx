"use client";

import { useState } from "react";
import { useNutrition } from "@/components/NutritionProvider";
import { mealGroups, type SavedMeal } from "@/lib/foodLibrary";
import { totals } from "@/lib/nutrition";
import styles from "./nutrition.module.css";

export default function SavedMeals({ choose, create }: {
  choose: (item: SavedMeal) => void;
  create: () => void;
}) {
  const { templates, mealStatus, saveTemplate } = useNutrition();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function pin(item: SavedMeal) {
    setBusy(true);
    setError("");
    try { await saveTemplate({ pinned: !item.pinned }, item.id); }
    catch { setError("Couldn’t change favorite. Try again."); }
    finally { setBusy(false); }
  }
  return <div className="stack-tight">
    {mealStatus ? <p role="status">{mealStatus}</p> : <>
      {!templates.length && <p className="small muted">Build a meal from scratch or save one from your food log. Pin favorites for quick access.</p>}
      <button className="btn" onClick={create}>+ Create meal</button>
      {error && <p role="alert">{error}</p>}
      {mealGroups(templates).map(({label, rows}) => rows.length > 0 && <section key={label}>
        <h3 className={styles.mealDivider}>{label}</h3>
        {rows.map(item => <div className={styles.templateRow} key={item.id}>
          <button onClick={() => choose(item)}>
            <strong>{item.name}</strong>
            <small>{item.meal} · {item.items.length} {item.items.length === 1 ? "food" : "foods"} · {Math.round(totals(item.items).calories)} cal</small>
          </button>
          <button disabled={busy} aria-label={(item.pinned ? "Unpin " : "Pin ") + item.name}
            onClick={() => pin(item)}>{item.pinned ? "★" : "☆"}</button>
        </div>)}
      </section>)}
    </>}
  </div>;
}
