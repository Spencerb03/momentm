import { useEffect } from "react";
import WeeklyChart from "@/app/nutrition/WeeklyChart";
import Link from "next/link";
import Card from "@/components/Card";
import { useNutrition } from "@/components/NutritionProvider";
import { parseDateKey, todayKey } from "@/lib/dates";
import { goalOn, macros, totals, type Food } from "@/lib/nutrition";
import { periodStart, type Period } from "@/lib/stats";

const round = (n: number) => Math.round(n).toLocaleString();

export default function NutritionCard({ period }: { period: Period }) {
  const { foods, goals, qualifies, status } = useNutrition();
  useEffect(() => {
    if (window.location.hash === "#nutrition") document.getElementById("nutrition")?.scrollIntoView();
  }, []);
  const today = todayKey();
  const start = periodStart(period, today);
  const days = new Map<string, Food[]>();
  for (const food of foods) {
    if (food.log_date > today || (start && food.log_date < start)) continue;
    const entries = days.get(food.log_date) ?? [];
    entries.push(food);
    days.set(food.log_date, entries);
  }
  const dates = [...days.keys()].sort().reverse();
  const sum = totals([...days.values()].flat());
  const target = goalOn(goals, today);
  const consumed = totals(days.get(today) ?? []).calories;

  return <Card id="nutrition" title="Nutrition">
    {status ? <p role="status">{status}</p> : <div className="stack-tight">
      <p><strong>Today</strong> · {round(consumed)}{target && ` / ${round(target.calories)}`} cal</p>
      <WeeklyChart/>
      <h3>{period === "all" ? "All time" : period === "7d" ? "Last 7 days" : "Last 30 days"}</h3>
      {days.size ? <>
        <div className="stat-grid" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
          <div className="stat-tile">
            <span className="stat-label">Avg. calories per logged day</span>
            <span className="stat-value">{round(sum.calories / days.size)}</span>
          </div>
          <div className="stat-tile">
            <span className="stat-label">Days with 2+ meal categories</span>
            <span className="stat-value">{dates.filter(qualifies).length}</span>
          </div>
        </div>
        <p className="small">Daily averages · {macros.map(({ key, label }) =>
          `${label} ${round(sum[key] / days.size)} g`).join(" · ")}</p>
        <p className="small muted">Includes partial days. Days without entries are excluded.</p>
        <details>
          <summary>Daily calories and goals ({days.size} {days.size === 1 ? "day" : "days"})</summary>
          <div className="stack-tight">
            {dates.map(date => {
              const goal = goalOn(goals, date);
              return <Link key={date} className="link-button" href={`/nutrition?date=${date}`}>
                {parseDateKey(date).toLocaleDateString(undefined, {month:"short", day:"numeric", year:"numeric"})}
                {" · "}{round(totals(days.get(date)!).calories)}{goal && ` / ${round(goal.calories)}`} cal
              </Link>;
            })}
          </div>
        </details>
      </> : <p className="muted">No foods logged in this period.</p>}
      <Link className="link-button" href="/nutrition">Open food log →</Link>
    </div>}
  </Card>;
}
