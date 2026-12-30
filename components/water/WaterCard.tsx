"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { addDays, parseDateKey, todayKey, toDateKey, weekRange } from "@/lib/dates";
import { listHabits } from "@/lib/data/habits";
import { setLogValue } from "@/lib/data/logs";
import { waterHistory, waterTarget, type WaterHistory } from "@/lib/data/water";
import { usePrefs } from "@/lib/prefsStore";
import { mlPerUnit, roundWater, waterDefaults, waterHabit, waterPace } from "@/lib/water";
import type { Habit } from "@/lib/types";
import WaterSettings from "./WaterSettings";
import css from "./water.module.css";

const fmt=(n:number)=>n.toLocaleString("en-US",{maximumFractionDigits:2});

function Bottle({fraction}:{fraction:number}) {
  const id=useId();
  const level=124-104*Math.min(1,fraction);
  const outline="M23 17H49V25Q49 29 56 34Q63 39 63 48V114Q63 125 52 125H20Q9 125 9 114V48Q9 39 16 34Q23 29 23 25Z";
  return <svg className={css.bottle} viewBox="0 0 72 130" aria-hidden="true">
    <defs><clipPath id={id}><path d={outline}/></clipPath></defs>
    <rect x="20" y="3" width="32" height="11" rx="3" fill="currentColor"/>
    <path d={outline} fill="var(--color-accent-soft)"/>
    <g clipPath={`url(#${id})`}>
      {fraction>0 && <path fill="currentColor" d={`M0 ${level} q18 -6 36 0t36 0V135H0Z`}/>}
      {[48,65,82,99].map(y=><path key={y} d={`M11 ${y}h10`} stroke="var(--color-text)" opacity=".55" strokeWidth="2"/>)}
      <path d="M54 49V109" stroke="white" opacity=".46" strokeWidth="4" strokeLinecap="round"/>
    </g>
    <path d={outline} stroke="currentColor" fill="none" strokeWidth="2.5"/>
  </svg>;
}

type Props={habit:Habit;date:string;value:number;goal:number;challenge?:number;save:(amount:number)=>Promise<void>};
export function WaterControls({habit,date,value,goal,challenge,save}:Props) {
  const {water,hydration_unit:unit}=usePrefs();
  const [amount,setAmount]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [now,setNow]=useState(()=>new Date());
  const snoozeKey="water-snooze-"+habit.id;
  const [snooze,setSnooze]=useState(()=>{
    try { return Number(sessionStorage.getItem(snoozeKey)) || 0; } catch { return 0; }
  });
  function snoozeReminder() {
    const until=Date.now()+3600000;
    setSnooze(until);
    try { sessionStorage.setItem(snoozeKey,String(until)); } catch { /* Storage disabled */ }
  }
  useEffect(()=>{
    const tick=()=>setNow(new Date());
    const timer=window.setInterval(tick,60000);
    document.addEventListener("visibilitychange",tick);
    return ()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",tick);};
  },[]);
  const source=mlPerUnit(habit.unit);
  const scale=source/mlPerUnit(unit);
  const presets=water?.presets??waterDefaults(unit);
  const pace=waterPace(now.getHours()*60+now.getMinutes(),value,goal);
  const today=toDateKey(now);
  async function record(ml:number,replace=false) {
    if (busy) return;
    const next=roundWater((replace?0:value)+ml/source);
    if(!Number.isFinite(next)||next<0 || (ml>0 && next===(replace?0:value))) {
      setError("Enter a larger amount for this habit’s unit.");
      return;
    }
    setBusy(true);setError("");
    try {await save(next);setAmount("");}
    catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  const valid=amount!=="" && Number(amount)>=0;
  return <>
    <div className={css.overview}>
      <Bottle fraction={goal>0?value/goal:0}/>
      <div aria-live="polite">
        <strong className={css.amount}>{fmt(value*scale)} <span>/ {fmt(goal*scale)} {unit}</span></strong>
        <p>{value>=goal?"Goal met":fmt((goal-value)*scale)+" "+unit+" left"}</p>
        <small className="muted">{challenge!=null && !water?.separate?"Challenge goal":habit.name+" · Daily goal"}</small>
        {challenge!=null && water?.separate && <p className="small">Challenge · {fmt(challenge*scale)} {unit}{value>=challenge?" ✓":""}</p>}
      </div>
    </div>
    {date===today && water?.reminders!==false && pace.behind && now.getTime()>=snooze &&
      <div className={css.reminder} role="status">
        <span>Time for a water break?</span>
        <button className="link-button" onClick={snoozeReminder}>Snooze 1 hr</button>
      </div>}
    {date<=today && <fieldset className={css.controls} disabled={busy}>
      <div className={css.quick}>
        {presets.map((p,i)=><button className="btn" key={i} onClick={()=>record(p.ml)}>
          {p.name && <small>{p.name}</small>}+ {fmt(p.ml/mlPerUnit(unit))} {unit}
        </button>)}
      </div>
      <div className={css.manual}>
        <input type="number" inputMode="decimal" min="0" step="any" className="input" aria-label={"Water amount in "+unit}
          placeholder={"Amount ("+unit+")"} value={amount} onChange={e=>setAmount(e.target.value)}/>
        <button className="btn btn-primary" disabled={!valid||Number(amount)<=0} onClick={()=>record(Number(amount)*mlPerUnit(unit))}>Add</button>
        <button className="btn" disabled={!valid} onClick={()=>record(Number(amount)*mlPerUnit(unit),true)}>Set total</button>
      </div>
    </fieldset>}
    {error && <p className="error-text" role="alert">{error}</p>}
  </>;
}

export function QuickWater({habit,date,value,goal,challenge,save}: Partial<Props> & Pick<Props,"date"|"save">) {
  if(date>todayKey()) return null;
  return <section className={`card ${css.water}`} aria-label="Quick water log">
    <div className={css.header}><h2>Water</h2>
      <Link className="link-button" href={`/nutrition?date=${date}#water`}>{habit?"History & settings":"Set up water"}</Link>
    </div>
    {habit && goal!=null && <WaterControls key={date+habit.id} habit={habit} date={date} goal={goal} challenge={challenge} value={value??0} save={save}/>}
  </section>;
}

export default function WaterCard({date,select}:{date:string;select:(date:string)=>void}) {
  const {water,hydration_unit:unit}=usePrefs();
  const [habits,setHabits]=useState<Habit[]>();
  const habit=waterHabit(habits??[],water?.habitId);
  const [data,setData]=useState<{id:string;history:WaterHistory}>();
  const history=data?.id===habit?.id?data?.history:undefined;
  const [editing,setEditing]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    if (location.hash==="#water") document.getElementById("water")?.scrollIntoView();
    let active=true;
    listHabits().then(rows=>{if(active)setHabits(rows);}).catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[]);
  useEffect(()=>{
    if(!habit)return;
    let active=true;
    waterHistory(habit).then(history=>{if(active)setData({id:habit.id,history});})
      .catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[habit]);
  const target=(d:string)=>waterTarget(habit!,history!,d,!!water?.separate);
  const met=(d:string)=>history!.values.has(d) && history!.values.get(d)!>=target(d).goal;
  const today=todayKey();
  let streak=0;
  if(habit && history) {
    let day=met(today)?today:addDays(today,-1);
    while(met(day)){streak++;day=addDays(day,-1);}
  }
  const start=weekRange(date).start;
  const week=Array.from({length:7},(_,i)=>addDays(start,i));
  const logged=week.filter(d=>history?.values.has(d));
  const scale=mlPerUnit(habit?.unit)/mlPerUnit(unit);
  const total=logged.reduce((s,d)=>s+history!.values.get(d)!,0)*scale;
  const max=history && habit?Math.max(1,...week.flatMap(d=>[target(d).goal,history.values.get(d)??0])):1;
  return <section id="water" className={`card ${css.water}`} aria-label="Water tracker">
    <div className={css.header}>
      <h2>Water</h2>
      {habit && history && <span className={css.streak}>{streak}-day streak</span>}
      {habits && !editing && <button className="link-button" onClick={()=>setEditing(true)}>{habit?"Edit water":"Set up water"}</button>}
    </div>
    {error && <p role="alert">{error}</p>}
    {habits && editing ? <WaterSettings habits={habits} current={habit} cancel={()=>setEditing(false)} done={h=>{
      setHabits([...habits.filter(item=>item.id!==h.id),h]);setEditing(false);setError("");
    }}/> : !habits || (habit && !history) ? !error && <p>Loading water…</p> : habit && history ? <>
      {date!==today && <strong>{parseDateKey(date).toDateString()}</strong>}
      <WaterControls key={date+habit.id} date={date} habit={habit} value={history.values.get(date)??0} {...target(date)}
        save={async amount=>{
          const saved=await setLogValue(habit.id,date,amount);
          setData(old=>old && old.id===habit.id?{id:old.id,history:{...old.history,values:new Map(old.history.values).set(date,saved.value)}}:old);
        }}/>
      <div className={css.header}>
        <button aria-label="Previous water week" onClick={()=>select(addDays(date,-7))}>‹</button>
        <strong>Week of {parseDateKey(start).toLocaleDateString(undefined,{month:"short",day:"numeric"})}</strong>
        <button aria-label="Next water week" onClick={()=>select(addDays(date,7))}>›</button>
      </div>
      <div className={css.week}>
        {week.map(d=>{
          const value=history.values.get(d);
          return <button key={d} aria-pressed={d===date} onClick={()=>select(d)} aria-label={parseDateKey(d).toDateString()+", "+(value==null?"no water logged":fmt(value*scale)+" "+unit)}>
            <b>{value==null?"":fmt(value*scale)}</b>
            <span><i style={{height:100*(value??0)/max+"%"}}/><em style={{bottom:100*target(d).goal/max+"%"}}/></span>
            {parseDateKey(d).toLocaleDateString(undefined,{weekday:"short"})}<br/>{parseDateKey(d).getDate()}
          </button>;
        })}
      </div>
      <p className="small muted">Dashed lines show daily goals. {logged.filter(met).length} days met.</p>
      <div className={css.header}><strong>{fmt(total)} {unit} total</strong><span>{logged.length?fmt(total/logged.length)+" "+unit:"—"} avg. per logged day</span></div>
    </> : <div className={css.overview}><Bottle fraction={0}/><p className="muted">Set a water goal or link a daily habit to track your streak and count water toward challenges.</p></div>}
  </section>;
}
