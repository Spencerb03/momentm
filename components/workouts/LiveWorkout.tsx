"use client";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useDrafts } from "@/components/drafts/Drafts";
import { activeId,activeContent,clockLabel,draftUrl,elapsed,type Clock,type WorkoutFields } from "@/lib/workoutDrafts";
import type {Lift} from "@/lib/liveStrength";
import type {WorkoutInput} from "@/lib/types";
import {todayKey,toDateKey} from "@/lib/dates";
import {emptyWorkout} from "@/lib/workouts";
import {cachedPrefs} from "@/lib/prefsStore";
import styles from "./live.module.css";

export function useStartWorkout() {
  const {store,entries,status}=useDrafts();
  const router=useRouter();
  const active=entries.find(e=>e.id===activeId&&(e.content||e.conflict));
  const ready=!!store && status!=="Checking account…";
  function start(input?:WorkoutInput,planned:number|null=null,planId?:string,lifts?:Lift[]) {
    if (!ready || active) throw Error("Resume your existing workout first.");
    const prefs=cachedPrefs();
    const w=input??emptyWorkout(todayKey(),{duration:prefs.default_duration,difficulty:prefs.default_difficulty});
    const content=activeContent(w,planned,planId);
    if(lifts)(content.fields as WorkoutFields).log.lifts=lifts;
    if (!store.save(activeId,content,null)) throw Error("Could not start a timer. Check Drafts.");
    void store.sync();
    router.push(draftUrl(activeId));
  }
  return {active,ready,start};
}
function Elapsed({timer}:{timer:Clock}) {
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    if (timer.stopped || timer.end) return;
    const tick=()=>setNow(Date.now());
    const key=setInterval(tick,1000);
    document.addEventListener("visibilitychange",tick);
    return ()=>{clearInterval(key);document.removeEventListener("visibilitychange",tick);};
  },[timer.stopped,timer.end]);
  return <span className={styles.clock}>{clockLabel(elapsed(timer,now))}</span>;
}
export function ActiveBanner({floating=false}:{floating?:boolean}) {
  const {entries}=useDrafts();
  const path=usePathname();
  const row=entries.find(e=>e.id===activeId);
  const timer=(row?.content?.fields as WorkoutFields|undefined)?.log.timer;
  if (!timer || (floating && path==="/drafts")) return null;
  return <Link className={floating?styles.floating:styles.banner} href={row?.conflict?"/drafts":draftUrl(activeId)}>
    <span>{row?.content?.title} · {row?.conflict?"Resolve":timer.end?"Review":timer.stopped?"Paused":"Resume"}</span>
    <Elapsed timer={timer}/>
  </Link>;
}
function localTime(t:number) {
  const date=new Date(t);
  return toDateKey(date)+"T"+date.toTimeString().slice(0,5);
}
export function Timer({timer,change,expand,expanded}:{timer:Clock;change:(t:Clock)=>void;expand:()=>void;expanded:boolean}) {
  const [warning,setWarning]=useState("");
  function finish(end:number) {
    if (!Number.isFinite(end)||end<timer.start+timer.paused||end>Date.now()) {
      setWarning("Choose an end after the start and before now.");return;
    }
    setWarning("");
    change({...timer,end,stopped:null});
  }
  return <div className={styles.panel}>
    <div className={styles.line}>
      <strong>{timer.end?"Workout summary":timer.stopped?"Paused":"In progress"}</strong>
      <button type="button" className="btn btn-small" onClick={expand}>{expanded?"Collapse":"Full screen"}</button>
    </div>
    <Elapsed timer={timer}/>
    <span className="small">Started {new Date(timer.start).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}
      {timer.planned ? " · "+timer.planned+" min planned":""}</span>
    {timer.end ? <>
      <label className="field">End time
        <input className="input" type="datetime-local" value={localTime(timer.end)}
          min={localTime(timer.start)}  onChange={e=>finish(new Date(e.target.value).getTime())}/>
      </label>
      <small>Review your details below. Duration is rounded to whole active minutes.</small>
    </> : <div className="card-actions">
      <button type="button" className="btn" onClick={()=>change(timer.stopped?
        {...timer,paused:timer.paused+Date.now()-timer.stopped,stopped:null}:{...timer,stopped:Date.now()})}>
        {timer.stopped?"Resume":"Pause"}
      </button>
      <button type="button" className="btn btn-primary" onClick={()=>finish(timer.stopped??Date.now())}>Finish</button>
    </div>}
    {warning && <small role="alert">{warning}</small>}
  </div>;
}
