"use client";

import { useState } from "react";
import { useNutrition } from "@/components/NutritionProvider";
import { mealGroups, type SavedMeal } from "@/lib/foodLibrary";
import { totals } from "@/lib/nutrition";
import styles from "./nutrition.module.css";

export default function SavedMeals({ choose, create, recipes = false }: {
  recipes?: boolean;
  choose: (item: SavedMeal) => void;
  create: () => void;
}) {
  const { templates: all, mealStatus, saveTemplate } = useNutrition();
  const [query,setQuery] = useState("");
  const templates = all.filter(m => !!m.recipe === recipes);
  const matches = templates.filter(m => [m.name,...m.items.map(f => f.name)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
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
      {!templates.length && <p className="small muted">{recipes ? "Build a recipe from ingredients or open a saved meal to turn it into a recipe." : "Build a meal from scratch or save one from your food log. Pin favorites for quick access."}</p>}
      <button className="btn" onClick={create}>+ Create {recipes ? "recipe" : "meal"}</button>
      {recipes && templates.length > 0 && <input className="input" type="search" aria-label="Search recipes" placeholder="Search recipes or ingredients" value={query} onChange={e=>setQuery(e.target.value)} />}
      {templates.length > 0 && !matches.length && <p>No matches.</p>}
      {error && <p role="alert">{error}</p>}
      {mealGroups(matches).map(({label, rows}) => rows.length > 0 && <section key={label}>
        <h3 className={styles.mealDivider}>{label}</h3>
        {rows.map(item => <div className={styles.templateRow} key={item.id}>
          <button onClick={() => choose(item)}>
            <strong>{item.name}</strong>
            <small>{item.meal} · {item.items.length} {item.items.length === 1 ? "food" : "foods"} · {Math.round(totals(item.items).calories / (item.recipe?.yieldCount ?? 1))} cal{recipes && " per serving"}</small>
          </button>
          <button disabled={busy} aria-label={(item.pinned ? "Unpin " : "Pin ") + item.name}
            onClick={() => pin(item)}>{item.pinned ? "★" : "☆"}</button>
        </div>)}
      </section>)}
    </>}
  </div>;
}
