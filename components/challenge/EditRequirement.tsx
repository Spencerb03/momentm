"use client";

import {useState} from "react";
import {editRequirement} from "@/lib/data/challenges";
import {todayKey} from "@/lib/dates";
import type {Habit,ChallengeRequirement} from "@/lib/types";

export default function EditRequirement({row,habits,done}:{row:ChallengeRequirement;habits:Habit[];done:()=>Promise<void>}){
  const [label,setLabel]=useState(row.label);
  const [mode,setMode]=useState(row.workout_rule?.frequency??(row.habit_id?"habit":"manual"));
  const [habitId,setHabitId]=useState(row.habit_id??"");
  const [target,setTarget]=useState(String(row.target??""));
  const [minutes,setMinutes]=useState(String(row.workout_rule?.minutes??30));
  const [days,setDays]=useState(String(row.workout_rule?.days??5));
  const [distinct,setDistinct]=useState(row.workout_rule?.distinctDays??true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const options=habits.filter(h=>!h.archived_at && h.frequency==="daily");
  const habit=options.find(h=>h.id===habitId);
  const workout=mode==="daily" || mode==="weekly";
  async function save(){
    if(!label.trim())return setError("Enter a requirement name.");
    if(mode==="habit" && !habit)return setError("Select a daily habit.");
    if(mode==="habit" && habit?.tracking_type==="numeric" && !(Number(target)>0))return setError("Enter a positive goal.");
    if(workout && (!Number.isInteger(Number(minutes)) || Number(minutes)<1 || Number(minutes)>1440))return setError("Choose 1–1440 minutes.");
    if(mode==="weekly" && (!Number.isInteger(Number(days)) || Number(days)<1 || Number(days)>7))return setError("Choose 1–7 workouts.");
    setBusy(true);
    try{
      await editRequirement(row,{label:label.trim(),habit_id:mode==="habit"?habitId:null,
        target:mode==="habit" && habit?.tracking_type==="numeric"?Number(target):null,
        workout_rule:workout?{frequency:mode==="weekly"?"weekly":"daily",minutes:Number(minutes),days:mode==="weekly"?Number(days):1,distinctDays:distinct}:null
      },todayKey());
      await done();
    }catch(e){setError((e as Error).message);setBusy(false);}
  }
  return <fieldset disabled={busy} className="field stack-tight">
    <label className="field">Requirement name<input className="input" value={label} maxLength={80} onChange={e=>setLabel(e.target.value)}/></label>
    <label className="field">How to complete
      <select className="input" value={mode} onChange={e=>{
        const next=e.target.value;
        setMode(next);
        if(next==="weekly")setLabel("Weekly workouts");
        if(next==="daily")setLabel("Daily workout");
      }}>
        <option value="manual">Check off manually</option><option value="habit">Link a daily habit</option>
        <option value="daily">One workout per day</option><option value="weekly">Weekly workout goal</option>
      </select>
    </label>
    {mode==="habit" && <>
      <select className="input" aria-label="Linked habit" value={habitId} onChange={e=>{setHabitId(e.target.value);setTarget(String(options.find(h=>h.id===e.target.value)?.target??""));}}>
        <option value="">Choose a habit</option>
        {options.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}
      </select>
      {habit?.tracking_type==="numeric" && <label className="field">Challenge goal ({habit.unit})<input className="input" type="number" value={target} onChange={e=>setTarget(e.target.value)}/></label>}
    </>}
    {workout && <label className="field">Minimum minutes per workout<input type="number" className="input" value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>}
    {mode==="weekly" && <>
      <label className="field">Workouts per week<input className="input" type="number" min="1" max="7" value={days} onChange={e=>setDays(e.target.value)}/></label>
      <label><input type="checkbox" checked={distinct} onChange={e=>setDistinct(e.target.checked)}/> Count only one workout per day</label>
      <small>Monday–Sunday. Only the last challenge day of the week is due. Earlier days allow rest.</small>
    </>}
    <small>Changes apply from today. Earlier days keep their settings.</small>
    {error && <small role="alert">{error}</small>}
    <button className="btn btn-primary" onClick={save}>Save requirement</button>
  </fieldset>;
}
