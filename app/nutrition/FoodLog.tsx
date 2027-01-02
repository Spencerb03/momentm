"use client";

import {household,displayQuantity} from "@/lib/foodQuantity";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { addDays, parseDateKey, todayKey, weekRange } from "@/lib/dates";
import { usePrefs } from "@/lib/prefsStore";
import { useDrafts } from "@/components/drafts/Drafts";
import {mealKey} from "./mealDraft";
import { useNutrition } from "@/components/NutritionProvider";
import { servingBasis, mealAt, macroStatus, macros, meals, totals, goalOn, extraFacts, extraTotal } from "@/lib/nutrition";
import WaterCard from "@/components/water/WaterCard";
import WeeklyChart, { CalendarPicker } from "./WeeklyChart";
import {importedFoods} from "@/lib/recipeImport";
import RecipeImport from "./RecipeImport";
import SavedMeals from "./SavedMeals";

import Card from "@/components/Card";

import Editor, { type Edit, type Start } from "./Editor";
import styles from "./nutrition.module.css";

const pretty = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });

export default function Nutrition() {
  const today = todayKey();
  const params = useSearchParams();
  const requested = params.get("date");
  const initial = requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) &&
    addDays(requested, 0) === requested ? requested : today;
  const openGoals = params.get("edit") === "goals";
  return <FoodLog key={initial + openGoals + (params.get("draft")??"")} today={today} initial={initial} openGoals={openGoals} />;
}

function FoodLog({ today, initial, openGoals }: { today: string; initial: string; openGoals: boolean }) {
  usePrefs();
  const [date, setDate] = useState(initial);
  const request=useSearchParams().get("draft");
  const {entries:pending}=useDrafts();
  const requestedMeal=meals.find(m=>m===request);
  const [edit, setEdit] = useState<Edit | null>(openGoals ? "goals" : requestedMeal ? {meal:requestedMeal}:null);
  const { foods, goals, count, qualifies, streak, status, refresh } = useNutrition();
  const [mealStart, setStart] = useState<Start>();
  const requestedTemplate=pending.find(e=>e.id===request && (e.content?.category==="recipe" || e.content?.category==="meal") && !e.conflict);
  const [dismissed,setDismissed]=useState(false);
  const resume=!dismissed && requestedTemplate;
  const selected = foods.filter(f => f.log_date === date);
  const sum = totals(selected);
  const eaten = sum.calories;
  const targets = goalOn(goals, date);
  const goal = targets?.calories ?? 0;
  const { start } = weekRange(date);
  const label = parseDateKey(date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

  useEffect(() => {
    if (!status && window.location.hash === "#food-log") {
      document.getElementById("food-log")?.scrollIntoView();
    }
  }, [status]);

  if (status) return <div className="stack"><h1>Nutrition</h1><p role="status">{status}</p>
    {!status.startsWith("Loading") && <button className="btn" onClick={refresh}>Retry</button>}</div>;

  return (
    <>
    {(edit || resume) && <Editor start={resume?{resume}:mealStart} edit={edit??{meal:mealAt(new Date())}} date={date} close={() => {
      setDismissed(true);
      setStart(undefined);
      setEdit(null);
      if(requestedMeal || resume) window.history.replaceState(null,"","/nutrition?date="+date);
      if (openGoals) window.history.replaceState(null, "", "/nutrition");
    }} />}
    <div className={`stack ${styles.page}`}>
      <header className={styles.row}>
        <h1>Nutrition</h1>
        <span className={styles.streak}>🔥 {streak}-day streak</span>
      </header>

      <section className={`card ${styles.calendar}`} aria-label="Food log calendar">
        <div className={styles.row}>
          <button aria-label="Previous week" onClick={() => setDate(addDays(date, -7))}>‹</button>
          <strong>{date === today && "Today · "}{label}</strong>
          <CalendarPicker date={date} select={setDate}/>
          <button aria-label="Next week" onClick={() => setDate(addDays(date, 7))}>›</button>
        </div>
        <div className={styles.week}>
          {Array.from({ length: 7 }, (_, i) => {
            const key = addDays(start, i);
            const d = parseDateKey(key);
            const logged = count(key);
            return (
              <button key={key} onClick={() => setDate(key)} aria-pressed={date === key}
                aria-label={`${d.toDateString()}, ${logged} meal categories logged`}>
                {d.toLocaleDateString(undefined, { weekday: "short" })}
                <b>{d.getDate()}</b>
                <i data-logged={logged > 0} />
              </button>
            );
          })}
        </div>
        {date !== today && <button className={styles.reset} onClick={() => setDate(today)}>Back to today</button>}
      </section>
      <div className={styles.row}>
        <h2>Daily nutrition</h2>
        <button className={styles.edit} onClick={() => setEdit("goals")}>{goalOn(goals, today) ? "Edit goals" : "Set goals"}</button>
      </div>
      <section className={`card ${styles.summary}`} aria-label="Daily calories and macros">
        <div className={styles.budget}>
          <div className={styles.ring}>
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="54" />
              <circle cx="60" cy="60" r="54" visibility={eaten && goal ? "visible" : "hidden"} pathLength="100" strokeDasharray={`${Math.min(100, eaten / (goal || 1) * 100)} 100`} />
            </svg>
            <b>{pretty(goal ? Math.abs(goal - eaten) : eaten)}</b>
            <span>cal {!goal ? "logged" : goal >= eaten ? "left" : "over"}</span>
          </div>
          <div className={styles.stats}>
            <div>Goal <b>{goal ? pretty(goal) : "—"}</b></div>
            <div>Consumed <b>{pretty(eaten)}</b></div>
            {!targets && <small>No goals set for this day.</small>}
          </div>
        </div>
        <div className={styles.macros}>
          {macros.map(({key, label}) => {
            const goal = targets?.[key];
            const value = sum[key];
            const status=goal==null?null:macroStatus(key,value,goal);
            return <div key={key}>
              <div className={styles.row}><strong>{label}</strong><span>{pretty(value)} / {goal ?? "—"} g</span></div>
              <div className={styles.track} data-over={status?.over}><div style={{ width: (goal ? Math.min(100, value / goal * 100) : status?.over?100:0) + "%" }} /></div>
              {status && <small>{status.text}</small>}
            </div>;
          })}
        </div>
        <details className={styles.details}>
          <summary>Nutrition details</summary>
          <dl className="stack-tight">
            {extraFacts.map(({ key, label, unit }) => {
              const { total, partial } = extraTotal(selected, key);
              return <div className={styles.row} key={key}>
                <dt>{label}</dt>
                <dd>
                  {partial && <span className="small muted">Partial · </span>}
                  {total == null ? "—" : `${pretty(total)} ${unit}`}
                </dd>
              </div>;
            })}
          </dl>
          <p className="small muted">A dash means no data. Partial totals include only foods with a reported value.</p>
        </details>
      </section>
      <div className={styles.row}>
        <h2 id="food-log" style={{scrollMarginTop:"5rem"}}>Food log</h2>
        <span className="muted small">{count(date)} of 4 categories</span>
      </div>
      <section className={`card ${styles.log}`} aria-label="Meals" key={date}>
        {meals.map(meal => {
          const unfinished=pending.some(e=>e.id===mealKey(date,meal) && e.content);
          const entries = selected.filter(f => f.meal === meal);
          return <div key={meal} className={styles.meal}>
            <details>
              <summary><strong>{meal}</strong><span>{pretty(totals(entries).calories)} cal</span></summary>
              {!entries.length && <p>Nothing logged yet.</p>}
              {entries.map(food => <div key={food.id}><button className={styles.entry} onClick={() => setEdit({ meal, food })}>
                {food.name} · {pretty(food.calories * food.servings)} cal
                <small>{food.ingredients && servingBasis(food.serving).unit === "g" && `${pretty(servingBasis(food.serving).size*food.servings)} g · `}{household(food.serving)?displayQuantity(food.servings*household(food.serving)!.amount)+" "+household(food.serving)!.unit:displayQuantity(food.servings)+" × "+food.serving} · Edit</small>
              </button>
              {food.ingredients && <details className={styles.ingredients}>
                <summary>Ingredients for this portion</summary>
                {food.ingredients.map((item,i)=><p key={i}>{item.name} · {(item.servings*food.servings).toLocaleString("en-US",{maximumFractionDigits:3})} × {item.serving}</p>)}
              </details>}
              </div>)}
              {entries.length > 0 && <button className="link-button" onClick={() => {
                setStart({create:entries}); setEdit({meal});
              }}>Save as meal</button>}
            </details>
            <button type="button" aria-label={unfinished?`Resume draft for ${meal}`:`Log food for ${meal}`} onClick={() => setEdit({ meal })}>
              {unfinished?"Resume draft":"Log food"}
            </button>
          </div>;
        })}
      </section>
      <p className="muted small" aria-live="polite">
        {qualifies(date) ? "Streak goal met." : "Log food in any two categories to count this day."} Check your streak progress in Today’s end-of-day review.
      </p>
      <WaterCard date={date} select={setDate}/>
      <WeeklyChart date={date} select={setDate}/>
      <Card title="Recipes">
        <RecipeImport open={imported=>{
          const meal=mealAt(new Date());
          setStart({recipe:true,imported,create:importedFoods(imported,meal,date)});
          setEdit({meal});
        }}/>
        <SavedMeals recipes resume={resume=>{setStart({resume});setEdit({meal:mealAt(new Date())});}} choose={template => {setStart({template}); setEdit({meal:template.meal});}}
          create={() => {setStart({create:[],recipe:true}); setEdit({meal:mealAt(new Date())});}} />
      </Card>
      <Card title="Saved meals">
        <SavedMeals resume={resume=>{setStart({resume});setEdit({meal:mealAt(new Date())});}} choose={template => {setStart({template}); setEdit({meal:template.meal});}}
          create={() => {setStart({create:[]}); setEdit({meal:mealAt(new Date())});}} />
      </Card>
    </div>
    </>
  );
}
