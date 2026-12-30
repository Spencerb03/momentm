"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { addDays, parseDateKey, todayKey, toDateKey, weekRange } from "@/lib/dates";
import { chartMetrics, extraFacts, extraTotal, weekNutrition, type Metric } from "@/lib/nutrition";
import { useNutrition } from "@/components/NutritionProvider";
import { usePrefs } from "@/lib/prefsStore";
import { usePrefsSection } from "@/components/settings/prefsSection";
import css from "./week.module.css";

const fmt = (n:number) => n.toLocaleString("en-US",{maximumFractionDigits:1});
const label = (date:string) => parseDateKey(date).toLocaleDateString("en-US",{month:"short",day:"numeric"});
const weekday = (date:string) => parseDateKey(date).toLocaleDateString("en-US",{weekday:"short"});

export function CalendarPicker({date,select}:{date:string;select:(date:string)=>void}) {
  const {foods}=useNutrition();
  const logged=useMemo(()=>new Set(foods.map(f=>f.log_date)),[foods]);
  const ref=useRef<HTMLDialogElement>(null);
  const [month,setMonth]=useState(date.slice(0,7)+"-01");
  const first=weekRange(month).start;
  const shift=(n:number)=>{
    const d=parseDateKey(month);
    d.setMonth(d.getMonth()+n);
    setMonth(toDateKey(d));
  };
  return <>
    <button className={css.icon} aria-label="Choose a date" onClick={()=>{setMonth(date.slice(0,7)+"-01");ref.current?.showModal();}}>
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18M8 15h2m4 0h2"/>
      </svg>
    </button>
    <dialog className={css.modal} ref={ref} aria-label="Food calendar">
      <div className={css.line}>
        <button aria-label="Previous month" onClick={()=>shift(-1)}>‹</button>
        <strong aria-live="polite">{parseDateKey(month).toLocaleDateString("en-US",{month:"long",year:"numeric"})}</strong>
        <button aria-label="Next month" onClick={()=>shift(1)}>›</button>
      </div>
      <div className={css.month}>
        {Array.from({length:7},(_,i)=><small key={i}>{weekday(addDays(first,i))}</small>)}
        {Array.from({length:42},(_,i)=>{
          const day=addDays(first,i);
          if(i>=35 && addDays(first,35).slice(0,7)!==month.slice(0,7)) return null;
          return <button key={day} data-out={day.slice(0,7)!==month.slice(0,7)} data-logged={logged.has(day)}
            aria-pressed={day===date} aria-label={parseDateKey(day).toDateString()+(logged.has(day)?", food logged":"")}
            onClick={()=>{select(day);ref.current?.close();}}>{parseDateKey(day).getDate()}<i/></button>;
        })}
      </div>
      <div className={css.line}><small>● Food logged</small>
        <button onClick={()=>{select(todayKey());ref.current?.close();}}>Today</button>
        <button onClick={()=>ref.current?.close()}>Close</button>
      </div>
    </dialog>
  </>;
}

function ChartOptions() {
  const s=usePrefsSection<{keys:string[]}>({
    read:p=>({keys:p.nutrition_metrics}),
    write:d=>({prefs:{nutrition_metrics:d.keys}}),
  });
  const keys=s.value.keys;
  return <details className={css.options}>
    <summary>Customize nutrients</summary>
    <div className={css.checks}>
      {chartMetrics.map(({key,label})=><label key={key}>
        <input type="checkbox" checked={keys.includes(key)} disabled={s.busy} onChange={()=>s.set({keys:keys.includes(key)?keys.filter(k=>k!==key):[...keys,key]})}/>{label}
      </label>)}
    </div>
    {!keys.length && <p>Choose at least one nutrient.</p>}
    <button className={css.save} disabled={!keys.length || !s.dirty || s.busy} onClick={()=>s.save()}>Save chart choices</button>
    <span role="status">{s.notice || s.error}</span>
  </details>;
}

export default function WeeklyChart({date,select}:{date?:string;select?:(date:string)=>void}) {
  const [anchor,setAnchor]=useState(()=>{
    const week=typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("week");
    return week && /^\d{4}-\d{2}-\d{2}$/.test(week) && addDays(week,0)===week ? week : todayKey();
  });
  const picked=date??anchor;
  const change=select??setAnchor;
  const {foods,goals}=useNutrition();
  const prefs=usePrefs();
  const {start,end}=weekRange(picked);
  const [key,setKey]=useState<Metric>("calories");
  const choices=chartMetrics.filter(m=>prefs.nutrition_metrics.includes(m.key));
  const current=choices.find(m=>m.key===key)??choices[0]??chartMetrics[0];
  const week=weekNutrition(foods,goals,Array.from({length:7},(_,i)=>addDays(start,i)),current.key);
  const {days,budget,used,average,total,within,compared,difference,logged}=week;
  const max=Math.max(1,...days.flatMap(d=>[d.target??0,d.value??0]))*1.14;
  const detail=useRef<HTMLDialogElement>(null);
  const [index,setIndex]=useState(0);
  const day=days[index];
  const unit=current.unit;
  const [month,year]=[end.slice(5,7),end.slice(0,4)];
  const crossesYear=start.slice(0,4)!==year;
  const range=label(start)+(crossesYear?", "+start.slice(0,4):"")+" – "+(start.slice(5,7)===month?parseDateKey(end).getDate():label(end))+(crossesYear || year!==todayKey().slice(0,4)?", "+year:"");
  const hasGoal=days.some(d=>d.target!=null);
  return <section aria-label="Weekly nutrition chart" className={css.chart} data-compact={!!date}>
    <div className={css.line}>
      <strong>Weekly nutrition</strong>
      {date ? <Link href={`/progress?week=${start}#nutrition`}>Details →</Link> : <CalendarPicker date={picked} select={change}/>}
    </div>
    <div className={css.line}>
      <button aria-label="Previous chart week" onClick={()=>change(addDays(picked,-7))}>‹</button>
      <strong aria-live="polite">{range}</strong>
      <button aria-label="Next chart week" onClick={()=>change(addDays(picked,7))}>›</button>
    </div>
    <div className={css.metrics}>
      {(choices.length?choices:[current]).map(m=><button key={m.key} aria-pressed={m.key===current.key} onClick={()=>setKey(m.key)}>{m.label}</button>)}
    </div>
    <div className={css.plot} aria-label={current.label+" in "+unit}>
      {days.map((d,i)=>{
        const over=d.target!=null && d.value!=null && d.value>d.target;
        const equal=d.target!=null && d.target===d.value;
        return <button key={d.date} data-empty={d.value==null} data-current={d.date===todayKey()}
          aria-label={parseDateKey(d.date).toDateString()+", "+(d.value==null?"No data":fmt(d.value)+" "+unit)+(d.target==null?"":", goal "+fmt(d.target))}
          onClick={()=>{setIndex(i);detail.current?.showModal();}}>
          <div className={css.column}>
            {d.value!=null && <div className={css.bar} data-over={over} style={{height:100*d.value/max+"%"}}>
              <b>{Math.abs(d.value)>=1000?Math.round(d.value):fmt(d.value)}{d.partial?"*":""}</b>
            </div>}
            {d.target!=null && <i title={"Goal "+fmt(d.target)} style={{bottom:100*d.target/max+"%"}}/>}
          </div>
          <span>{weekday(d.date)}</span>
          <strong>{parseDateKey(d.date).getDate()}{equal?" ✓":over?" ↑":""}</strong>
        </button>;
      })}
    </div>
    <div className={css.legend}>
      <span>{logged}/7 days · {unit}</span>
      {hasGoal && <span>┄ Goal · ✓ Met · ↑ Over</span>}
    </div>
    {week.partial && <small>* Partial totals include only foods with reported values.</small>}
    {!logged && <small>No {current.label.toLowerCase()} recorded this week. Tap a day to open its log.</small>}
    <dl className={css.stats}>
      <div><dt>Daily average</dt><dd>{average==null?"—":fmt(average)+" "+unit}</dd></div>
      <div><dt>Weekly total</dt><dd>{logged?fmt(total)+" "+unit:"—"}</dd></div>
      {hasGoal && <>
        <div><dt>Avg. vs goal</dt><dd>{difference==null?"—":(difference>0?"+":"")+fmt(difference)+" "+unit}</dd></div>
        <div><dt>At or below goal</dt><dd>{compared?within+" of "+compared:"—"}</dd></div>
      </>}
    </dl>
    {budget>0 ? <div className={css.budget}>
      <div className={css.line}><strong>Weekly budget</strong><strong>{fmt(budget)} cal</strong></div>
      <div className={css.track}><div style={{width:Math.min(100,100*used/budget)+"%"}}/></div>
      <div className={css.line}><span>{fmt(used)} logged</span><span>{fmt(Math.abs(budget-used))} {used>budget?"over":"left"}</span></div>
      {week.targetDays<7 && <small>Includes only the {week.targetDays} days with a goal.</small>}
    </div> : <Link href="/nutrition?edit=goals">Set calorie goals and weekly budget →</Link>}
    {!date && <>
      <details className={css.options}>
        <summary>Daily breakdown · {current.label}</summary>
        <div className={css.compare}>
          <small>Day</small><small>Logged</small><small>Goal</small><small>Difference</small>
        </div>
        {days.map((d,i)=><button className={css.compare} key={d.date}
          onClick={()=>{setIndex(i);detail.current?.showModal();}}>
          <span>{weekday(d.date)} {parseDateKey(d.date).getDate()}</span>
          <span>{d.value==null?"—":fmt(d.value)+(d.partial?"*":"")}</span>
          <span>{d.target==null?"—":fmt(d.target)}</span>
          <span>{d.target==null || d.value==null?"—":(d.value>d.target?"+":"")+fmt(d.value-d.target)}</span>
        </button>)}
      </details>
      <p className="muted small">Averages skip blank days. Goal comparisons use each day’s target. Partial food logs count.</p>
    </>}
    <ChartOptions/>
    <dialog ref={detail} className={css.modal} aria-label="Daily breakdown">
      <div className={css.line}><strong>{weekday(day.date)}, {label(day.date)}</strong><button aria-label="Close breakdown" onClick={()=>detail.current?.close()}>×</button></div>
      {!day.items.length ? <p>No foods logged.</p> : chartMetrics.map(m=>{
        const extra=extraFacts.find(f=>f.key===m.key);
        const k=m.key as keyof typeof day.sum;
        const {total,partial}=extra?extraTotal(day.items,extra.key):{total:day.sum[k],partial:false};
        const target=extra?null:day.goal?.[k];
        return <div key={m.key} className={css.detail}><span>{m.label}</span><strong>{total==null?"—":fmt(total)+(target==null?"":" / "+fmt(target))+" "+m.unit+(partial?"*":"")}</strong></div>;
      })}
      {extraFacts.some(f=>extraTotal(day.items,f.key).partial) && <small>* Partial total</small>}
      {date ? <button className={css.save} onClick={()=>{change(day.date);detail.current?.close();document.getElementById("food-log")?.scrollIntoView();}}>Open food log</button>
        : <Link className={css.save} href={`/nutrition?date=${day.date}#food-log`}>Open food log</Link>}
    </dialog>
  </section>;
}
