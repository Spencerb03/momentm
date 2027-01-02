"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {useDrafts} from "@/components/drafts/Drafts";
import {mealKey} from "@/app/nutrition/mealDraft";
import Editor from "@/app/nutrition/Editor";
import { useNutrition } from "@/components/NutritionProvider";
import { toDateKey } from "@/lib/dates";
import { goalOn, macros, macroStatus, mealAt, totals, type Meal } from "@/lib/nutrition";

export default function QuickMeal({ date }: { date: string }) {
  const {entries:drafts}=useDrafts();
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
  const total=totals(daily);
  const eaten = Math.round(total.calories);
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
        {drafts.some(e=>e.id===mealKey(date,meal)&&e.content)?"Resume draft":"Log food"}
      </button>
      {!status && <p className="small">
        <strong>Today</strong> · {eaten.toLocaleString()}{target && ` / ${target.calories.toLocaleString()}`} cal
        {target ? null
          : <> · <Link className="link-button" href="/nutrition?edit=goals">Set goals</Link></>}
      </p>}
      {target&&!status&&<div style={{gridColumn:"1/-1",flexBasis:"100%",padding:12,borderRadius:14,background:"var(--color-surface)",borderLeft:"3px solid var(--color-accent)"}}>
      <strong>{Math.max(0,target.calories-eaten).toLocaleString()} cal remaining</strong>
      <div className="small">{macros.map(({key,label})=>{
        const status=macroStatus(key,total[key],target[key]);
        return <div key={key} style={{display:"flex",justifyContent:"space-between",gap:8}}>
          {label}<span>{status.over && <span aria-hidden style={{color:"#d89521"}}>● </span>}{status.text}</span>
        </div>;
      })}</div></div>}
      {editing && <Editor edit={{ meal: editing }} date={date} close={() => setEditing(null)} />}
      {status && !status.startsWith("Loading") && <p className="small error-text">{status}</p>}
    </section>
  );
}
