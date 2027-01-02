"use client";
import NutritionStats from "./NutritionStats";
import {useNutrition} from "@/components/NutritionProvider";
import WorkoutRecords from "./WorkoutRecords";
import {useRef,useState,useSyncExternalStore} from "react";
import Image from "next/image";
import {Trophy,tracked,useAwards} from "@/components/Awards";
import {parseDateKey,toDateKey,todayKey,weekRange,formatLongDate} from "@/lib/dates";
import {workoutStats} from "@/lib/stats";
import catalog from "./catalog.json";
import styles from "./awards.module.css";

const groups=Array.from(new Set(catalog.map(r=>r.category)));
type Award=typeof catalog[number];
function Badge({award,earned}:{award:Award;earned:boolean}){
  if(award.hidden)return <Image alt="" src="/secret_locked.svg" width={65} height={65}/>;
  if(earned)return <span className={styles.medal}><Trophy size={32}/></span>;
  return <svg aria-hidden width="65" height="65" viewBox="0 0 70 70" fill="none" stroke="currentColor" strokeWidth="2.3" strokeDasharray="1 6" strokeLinecap="round">
    {award.type==="tier"?<path d="M35 3L63 19V51L35 67L7 51V19Z"/>:award.category.startsWith("Journey")?<path d="M7 11Q35 -2 63 11V32Q61 54 35 67Q9 54 7 32Z"/>:<circle cx="35" cy="35" r="30"/>}
  </svg>;
}
export default function Achievements(){
  const {earned,history,summary,dismiss,metrics,message,user}=useAwards();
  const {streak}=useNutrition();
  const [filter,setFilter]=useState("All");
  const [query,setQuery]=useState("");
  function progress(a:Award){
    const series=a.id.match(/^m15_([1-7])_/i)?.[1];
    const goal=Number(a.threshold?.replaceAll(",",""));
    const nutrition=a.id.match(/^m17_([1-5])_/);
    if(nutrition && goal){
      const k=nutrition[1];
      return {value:metrics?.nutrition?.[k]??0,goal,unit:k==="4"?"meals":k==="5"?"consecutive days":"days"};
    }
    const performance=a.id.match(/^m16_(\d+)_/);
    const schedule=a.id.match(/^m15_([89])_/);
    if(performance || schedule){
      const k=performance?Number(performance[1]):Number(schedule?.[1])+6;
      const target=k===9?({bronze:5,silver:10,gold:21.0975,platinum:42.195}[a.tier??""]??0):goal;
      const unit=["","mi","mi","yd","mi","lb","reps","exercises","mi","km","yd","mi","lb","min","weeks","consecutive weeks"][k];
      return {value:metrics?.performance?.[k]??0,goal:target,unit};
    }
    const group=a.id.match(/^m14_([1-7])_/i)?.[1];
    if(group && goal){
      const unit=["","perfect days","consecutive days","perfect weeks","perfect months","habit completions","active days","years"][Number(group)];
      return {value:metrics?.consistency?.[group]??0,goal,unit};
    }
    if(series && goal){
      const total=metrics?.series[series]??0;
      return {value:series==="2"?total/60:total,goal,unit:series==="2"?"hours":"workouts"};
    }
    if(a.id==="m21_3")return {value:metrics?.week??0,goal:3,unit:"types this week"};
    if(a.id==="m15_month" || a.id==="m21_6")return {value:metrics?.month??0,goal:a.id==="m15_month"?5:4,unit:"types this month"};
    return null;
  }
  function ratio(a:Award){const p=progress(a);return p?p.value/p.goal:0;}
  function show(a:Award){select(a);modal.current?.showModal();}
  const visible=catalog.filter(a=>{
    if(![a.name,a.category,a.requirement,a.tier].join(" ").toLowerCase().includes(query.trim().toLowerCase()))return false;
    if(filter==="Earned")return !!earned[a.id];
    if(filter==="Locked")return tracked.has(a.id) && !earned[a.id];
    if(filter==="In progress")return ratio(a)>0 && (!earned[a.id] || a.repeatable);
    return true;
  });
  const recent=catalog.filter(a=>earned[a.id]).sort((a,b)=>earned[b.id].localeCompare(earned[a.id])).slice(0,6);
  const next=catalog.filter(a=>!earned[a.id] && ratio(a)>0).sort((a,b)=>ratio(b)-ratio(a)).slice(0,6);
  const recordsLink=useSyncExternalStore(()=>()=>{},()=>window.location.hash==="#records",()=>false);
  const [tab,setStats]=useState<boolean>();
  const stats=tab??recordsLink;
  const [selected,select]=useState<Award>();
  const modal=useRef<HTMLDialogElement>(null);
  const key="momentm.awards.open."+user;
  const [open,setOpen]=useState<string[]>(()=>{
    try{return JSON.parse(localStorage.getItem(key)??"[]");}catch{return [];}
  });
  function expand(next:string[]){
    setOpen(next);
    try{localStorage.setItem(key,JSON.stringify(next));}catch{}
  }
  const count=Object.keys(earned).length;
  const selectedProgress=selected && progress(selected);
  const dates=selected?history[selected.id]??[]:[];
  function strip(title:string,list:Award[],recent:boolean){
    return list.length>0 && <section className="stack-tight"><h2>{title}</h2>
      <div className={styles.strip}>{list.map(a=><button key={a.id} onClick={()=>show(a)}>
        <Badge award={a} earned={!!earned[a.id]}/><strong>{a.name}</strong>
        <small>{recent?earned[a.id]:Math.min(100,Math.floor(100*ratio(a)))+"%"}</small>
      </button>)}</div>
    </section>;
  }
  return <div className="stack">
    <h1>{stats?"Statistics":"Achievements"}</h1>
    <div className={styles.tabs}>{["Achievements","Statistics"].map((label,i)=><button key={label} className={stats===!!i?"btn btn-primary":"btn"} aria-pressed={stats===!!i} onClick={()=>setStats(!!i)}>{label}</button>)}</div>
    {message?<p role="status">{message}</p>:stats?<Statistics/>:<>
      <section className={styles.hero}>
        <Trophy size={42}/><div><strong>{count} of {tracked.size} earned</strong><p>{Math.round(100*count/tracked.size)}% of active awards · {catalog.length} in the catalog</p></div>
        <progress className={styles.meter} value={count} max={tracked.size}/>
      </section>
      {summary && <div className="card" role="status">Your history unlocked {count} awards. <button className="link-button" onClick={dismiss}>Dismiss</button></div>}
      {strip("Recently earned",recent,true)}
      {strip("Closest to unlocking",next,false)}
      <small className="muted">Preview · Progress includes active awards only. Weekly and monthly awards finalize after the period ends. Artwork is temporary.</small>
      <input className="input" type="search" aria-label="Search awards" placeholder="Search awards" value={query} onChange={e=>setQuery(e.target.value)}/>
      <select className="input" aria-label="Filter awards" value={filter} onChange={e=>setFilter(e.target.value)}>
        {["All","Earned","Locked","In progress"].map(f=><option key={f}>{f}</option>)}
      </select>
      {!visible.length && <small>No matching awards.</small>}
      <div className="row-actions"><button className="link-button" onClick={()=>expand(groups)}>Expand all</button><button className="link-button" onClick={()=>expand([])}>Collapse all</button></div>
      {groups.map(group=>{
        const awards=visible.filter(a=>a.category===group);
        if(!awards.length)return null;
        const live=catalog.filter(a=>a.category===group && tracked.has(a.id));
        const done=live.filter(a=>earned[a.id]).length;
        const expanded=open.includes(group);
        return <section key={group} className={styles.section}>
          <button className={styles.heading} aria-expanded={expanded} onClick={()=>expand(expanded?open.filter(x=>x!==group):[...open,group])}>
            <strong>{group.replace(" achievements","")}</strong>
            <span>{live.length?done+" / "+live.length:awards.length+" planned"} {expanded?"−":"+"}</span>
          </button>
          {!!live.length && <progress className={styles.meter} max={live.length} value={done}/>}
          {expanded && <div className={styles.grid}>{awards.map(a=><button key={a.id} onClick={()=>{
            show(a);
          }}>
            <Badge award={a} earned={!!earned[a.id]}/>
            <strong>{a.name}</strong>
            <small>{earned[a.id]?(a.repeatable?"× "+history[a.id].length:"Earned"):a.tier??(tracked.has(a.id)?"Locked":"")}</small>
          </button>)}</div>}
        </section>;
      })}
      <dialog ref={modal} className="sync-sheet">
        {selected && <div className={styles.detail}>
          <Badge award={selected} earned={!!earned[selected.id]}/>
          <h2>{selected.name}</h2>
          <p>{selected.requirement}</p>
          {selected.id.startsWith("m17_5_") && <small>Log two different meal categories each day. Current streak {streak} · Best {metrics?.nutrition?.[5]??0} days</small>}
          {selected.id.startsWith("m17_4_") && <small>Each meal category, including Snacks, counts once per day.</small>}
          {selected.id.startsWith("m17_3_") && <small>Meet your protein minimum and stay within your calorie, carb and fat budgets. Hydration is tracked separately.</small>}
          {selected.id.startsWith("m14_2_") && <small>Current streak {metrics?.current??0} · Best {metrics?.consistency?.[2]??0} days</small>}
          {selectedProgress && <>
            <progress className={styles.meter} max={selectedProgress.goal} value={Math.min(selectedProgress.goal,selectedProgress.value)}/>
            <small>{Number(selectedProgress.value.toFixed(2))} / {selectedProgress.goal} {selectedProgress.unit}</small>
          </>}
          {selected.repeatable && dates.length>0?<><strong>Earned × {dates.length}</strong>
            <ol className={styles.history}>{dates.map(date=><li key={date}>{formatLongDate(date)}</li>)}</ol></>:
          !selected.hidden && <small>{earned[selected.id]?"Earned "+formatLongDate(earned[selected.id]):tracked.has(selected.id)?"Locked":"Tracking coming later"}</small>}
          <button className="btn" onClick={()=>modal.current?.close()}>Close</button>
        </div>}
      </dialog>
    </>}
  </div>;
}
function Statistics(){
  const {workouts,foods,challenges}=useAwards();
  const today=todayKey();
  const [period,setPeriod]=useState("All time");
  const [from,setFrom]=useState(weekRange(today).start);
  const [to,setTo]=useState(today);
  const start=period==="This week"?weekRange(today).start:period==="This month"?today.slice(0,7)+"-01":period==="This year"?today.slice(0,4)+"-01-01":period==="Custom"?from:"";
  const end=period==="Custom"?to:today;
  const inside=(day:string)=>day>=start && day<=end;
  const activity=workouts.filter(w=>inside(w.workout_date));
  const stats=workoutStats(activity,end,"all");
  const food=foods.filter(f=>inside(f.log_date));
  const dates=new Set(food.map(f=>f.log_date));
  const started=challenges.filter(c=>inside(c.start_date));
  const rows=[
    ["Workouts",stats.count],["Workout time",stats.minutes+" min"],["Workout days",new Set(activity.map(w=>w.workout_date)).size],
    ["Days with food logged",dates.size],["Challenges started",started.length],
    ["Challenges completed",challenges.filter(c=>c.status==="completed" && c.ended_on && inside(c.ended_on)).length]
  ];
  const protein=new Map<string,number>();
  for(const f of food)protein.set(f.log_date,(protein.get(f.log_date)??0)+f.protein*f.servings);
  const best=[...protein].sort((a,b)=>b[1]-a[1])[0];
  if(best)rows.push(["Highest protein day",Math.round(best[1]*10)/10+" g · "+best[0]]);
  return <>
    <WorkoutRecords/>
    <ConsistencyCalendar/>
    <select className="input" aria-label="Time period" value={period} onChange={e=>setPeriod(e.target.value)}>
      {["This week","This month","This year","All time","Custom"].map(o=><option key={o}>{o}</option>)}
    </select>
    {period==="Custom" && <div className="field-row"><label className="field">From<input type="date" className="input" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="field">Through<input type="date" className="input" value={to} max={today} onChange={e=>setTo(e.target.value)}/></label></div>}
    {start>end || !end || (period==="Custom" && !from)?<p>Choose a valid date range.</p>:<details className="card" open><summary>Overview</summary>
      {rows.map(([label,value])=><div className={styles.heading} key={label}>{label}<strong>{value}</strong></div>)}
      <small>Nutrition averages include only days with food logged.</small>
    </details>}
    {start<=end && end && (period!=="Custom" || from) && <NutritionStats food={food} start={start} end={end}/>}
  </>;
}

function ConsistencyCalendar(){
  const {metrics}=useAwards();
  const today=todayKey();
  const [month,setMonth]=useState(today.slice(0,7));
  if(!metrics?.calendar)return <p>Consistency tracking needs the Phase 3 database update.</p>;
  const first=parseDateKey(month+"-01");
  const offset=(first.getDay()+6)%7;
  function shift(n:number){
    return toDateKey(new Date(first.getFullYear(),first.getMonth()+n,1)).slice(0,7);
  }
  const length=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
  const labels:Record<string,string>={perfect:"Perfect",partial:"Partial",missed:"Missed",rest:"Unscheduled",pending:"In progress",unknown:"Unknown"};
  return <section className="card stack-tight">
    <h2>Consistency</h2>
    <small>Perfect day streak · {metrics.current} current · {metrics.consistency?.[2]??0} best</small>
    <div className={styles.heading}>
      <button className="btn" aria-label="Previous month" onClick={()=>setMonth(shift(-1))}>‹</button>
      <strong>{first.toLocaleDateString(undefined,{month:"long",year:"numeric"})}</strong>
      <button className="btn" aria-label="Next month" disabled={month>=today.slice(0,7)} onClick={()=>setMonth(shift(1))}>›</button>
    </div>
    <div className={styles.calendar}>
      {["M","T","W","T","F","S","S"].map((day,i)=><small key={i}>{day}</small>)}
      {Array.from({length},(_,i)=>{
        const date=month+"-"+String(i+1).padStart(2,"0");
        const state=date>today?"future":metrics.calendar?.[date]??(date<(metrics.joined??today)?"unknown":"rest");
        return <span key={date} data-state={state} style={{gridColumnStart:i===0?offset+1:undefined}}
          aria-current={date===today?"date":undefined} aria-label={date+" "+(labels[state]??"Future")} title={labels[state]}>{i+1}</span>;
      })}
    </div>
    <div className={styles.legend}>{Object.entries(labels).map(([key,label])=><small key={key}><i data-state={key}/>{label}</small>)}</div>
    <small className="muted">Unscheduled and unknown days pause your streak. Weekly goals count toward weeks and months only.</small>
  </section>;
}
