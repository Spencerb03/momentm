"use client";
import {useEffect,useState} from "react";
import {Trophy,useAwards} from "@/components/Awards";
import {useProfile} from "@/components/ProfileProvider";
import {usePrefs} from "@/lib/prefsStore";
import {formatLongDate,todayKey} from "@/lib/dates";
import {supabase} from "@/lib/supabase";
import {activities,bestLabel,events,exerciseGroup,exerciseLabels,strengthLabels,workoutRecords,type ManualBest} from "@/lib/workoutRecords";
import styles from "./awards.module.css";

const races=Object.entries(events).flatMap(([key,list])=>Object.keys(list).map(name=>activities[key as keyof typeof activities]+"|Fastest "+name));
const options=[...races,...strengthLabels.map(label=>activities.strength+"|"+label),...exerciseLabels.map(label=>"Exercise|"+label)];
export default function WorkoutRecords(){
  const {metrics,workouts,user}=useAwards();
  const {profile}=useProfile();
  const weight_unit=usePrefs().weight_unit;
  const today=todayKey();
  const [year,setYear]=useState("");
  const [query,setQuery]=useState("");
  const [manual,setManual]=useState<ManualBest[]>([]);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [event,setEvent]=useState(races[0]);
  const key="momentm.records."+user;
  const [open,setOpen]=useState<string[]>(()=>{
    try{return JSON.parse(localStorage.getItem(key)??'["General workouts"]');}catch{return ["General workouts"];}
  });
  function expand(next:string[]){
    setOpen(next);
    try{localStorage.setItem(key,JSON.stringify(next));}catch{}
  }
  useEffect(()=>{
    let active=true;
    if(user && supabase)void supabase.from("workout_bests").select("*").eq("user_id",user).order("achieved",{ascending:false}).then(({data,error})=>{
      if(!active)return;
      if(error)setError("Couldn’t load manual records. Check the Phase 4 database update.");
      else setManual(data as ManualBest[]);
    });
    return ()=>{active=false;};
  },[user]);
  const groups=workoutRecords(workouts,metrics?.schedule??{},manual,year,today,{...profile,weight_unit});
  const years=Array.from(new Set([today,...workouts.map(w=>w.workout_date),...manual.map(r=>r.achieved),...Object.keys(metrics?.schedule??{})].map(day=>day.slice(0,4)))).sort().reverse();
  const [group,label]=event.split("|");
  const timed=label.startsWith("Fastest");
  const unit=timed || label==="Longest hold"?"s":/reps/i.test(label)?"reps":label==="Workout sets"?"sets":weight_unit;
  async function save(form:HTMLFormElement){
    if(!supabase || busy)return;
    const data=new FormData(form);
    const achieved=String(data.get("date")),value=Number(data.get("amount"))+Number(data.get("minutes"))*60;
    const name=String(data.get("exercise")??"").trim();
    if(group==="Exercise" && (!name || name.includes("|")))return setError("Enter an exercise name without a vertical bar.");
    if(value<=0 || achieved>today)return setError("Enter a positive result and a date through today.");
    setBusy(true);
    const result=await supabase.from("workout_bests").insert({achieved,value,unit,event:group==="Exercise"?exerciseGroup(name)+"|"+label:event}).select().single();
    setBusy(false);
    if(result.error)return setError(result.error.message);
    setManual([result.data as ManualBest,...manual]);
    setError("");setYear("");setQuery("");form.reset();setEvent(races[0]);
  }
  async function remove(row:ManualBest){
    if(!supabase || busy || !confirm("Delete this manual record?"))return;
    setBusy(true);
    const result=await supabase.from("workout_bests").delete().eq("id",row.id);
    setBusy(false);
    if(result.error)return setError(result.error.message);
    setManual(manual.filter(r=>r.id!==row.id));
  }
  const list=[...groups].filter(([name])=>name.toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="card stack-tight" id="records">
    <h2>Workout personal records</h2>
    <select className="input" aria-label="Record year" value={year} onChange={e=>setYear(e.target.value)}>
      <option value="">All time</option>{years.map(y=><option key={y}>{y}</option>)}
    </select>
    <input className="input" type="search" placeholder="Find an activity or exercise" aria-label="Search personal records" value={query} onChange={e=>setQuery(e.target.value)}/>
    <div className="row-actions"><button className="link-button" onClick={()=>expand([...groups.keys()])}>Expand all</button>
      <button className="link-button" onClick={()=>expand([])}>Collapse all</button></div>
    {!list.length && <small>{query?"No matching records.":"Log a workout or add a historical best to get started."}</small>}
    {list.map(([name,records])=>{
      const expanded=open.includes(name);
      return <div key={name} className={styles.section}>
        <button className={styles.heading} aria-expanded={expanded} onClick={()=>expand(expanded?open.filter(n=>n!==name):[...open,name])}>
          <strong>{name}</strong><span>{records.size} {expanded?"−":"+"}</span>
        </button>
        {expanded && <div className={styles.records}>{[...records.values()].map(r=><div key={r.name}>
          <Trophy size={19}/><small>{r.name}</small><strong>{bestLabel(r.value,r.unit)}</strong><small>{formatLongDate(r.day)}</small>
        </div>)}</div>}
      </div>;
    })}
    <small className="muted">Race times use exact distances and logged minutes. Add a precise time below. Estimated one-rep max uses the Epley formula for 2–10 reps.</small>
    <details><summary>Manual records ({manual.length})</summary>
      <form className="stack-tight" onSubmit={e=>{e.preventDefault();void save(e.currentTarget);}}>
        <small>Historical bests count here only. They won’t log a workout or earn an award.</small>
        <label className="field">Record<select className="input" value={event} onChange={e=>setEvent(e.target.value)}>
          {options.map(v=><option key={v} value={v}>{v.replace("|"," · ")}</option>)}
        </select></label>
        {group==="Exercise" && <label className="field">Exercise<input name="exercise" className="input" required maxLength={60}/></label>}
        <label className="field">Date achieved<input type="date" className="input" name="date" max={today} required defaultValue={today}/></label>
        <div className="field-row" key={event}>
          {timed && <label className="field">Minutes<input className="input" type="number" min="0" inputMode="numeric" name="minutes"/></label>}
          <label className="field">{timed?"Seconds":"Result ("+unit+")"}<input className="input" type="number" min="0" max={timed?59.99:undefined} step={["sets","reps"].includes(unit)?1:0.01} name="amount" inputMode="decimal" required={!timed}/></label>
        </div>
        <button className="btn btn-primary" disabled={busy}>Save record</button>
      </form>
      {manual.map(r=><div className={styles.heading} key={r.id}><small>{r.event.replace("|"," · ")}<br/>{bestLabel(r.value,r.unit)} · {r.achieved}</small>
        <button className="link-button" disabled={busy} onClick={()=>remove(r)}>Delete</button></div>)}
    </details>
    {error && <p role="alert">{error}</p>}
  </section>;
}
