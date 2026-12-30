"use client";

import { useState } from "react";
import { createHabit, updateHabit } from "@/lib/data/habits";
import { savePreferences, getPreferences } from "@/lib/data/preferences";
import { applyPrefs, cachedPrefs, usePrefs } from "@/lib/prefsStore";
import { canTrackWater, mlPerUnit, roundWater, waterDefaults } from "@/lib/water";
import type { Habit } from "@/lib/types";
import css from "./water.module.css";

export default function WaterSettings({habits,current,done,cancel}:{
  habits:Habit[];current?:Habit;done:(habit:Habit)=>void;cancel:()=>void;
}) {
  const {water,hydration_unit:unit}=usePrefs();
  const options=habits.filter(canTrackWater);
  const [id,setId]=useState(current?.id??"");
  const selected=options.find(h=>h.id===id);
  const [goal,setGoal]=useState(current?String(current.target):"");
  const [separate,setSeparate]=useState(water?.separate??false);
  const [reminders,setReminders]=useState(water?.reminders??true);
  const [presets,setPresets]=useState(()=>(water?.presets??waterDefaults(unit)).map(p=>({
    name:p.name,amount:String(roundWater(p.ml/mlPerUnit(unit))),ml:p.ml
  })));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [created,setCreated]=useState<Habit>();
  async function save(e:React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const prefs=await getPreferences()??cachedPrefs();
      const target=Number(goal);
      const old=created??selected;
      const habit=old ? (old.target===target?old:await updateHabit(old,{...old,target})) :
        await createHabit({name:"Water",category:"hydration",tracking_type:"numeric",frequency:"daily",
          unit,target,goal_direction:"at_least",workout_activities:null});
      if(!old) setCreated(habit);
      const next={...prefs,water:{habitId:habit.id,separate,reminders,
        presets:presets.map(p=>({name:p.name.trim(),ml:p.ml}))}};
      await savePreferences(next);
      applyPrefs(next);
      done(habit);
    } catch(err) {setError((err as Error).message);}
    finally {setBusy(false);}
  }
  return <form onSubmit={save}>
    <fieldset className="field stack-tight" disabled={busy}>
      <label className="field">Linked daily habit
        <select className="input" disabled={!!created} value={id} onChange={e=>{
          const next=options.find(h=>h.id===e.target.value);
          setId(e.target.value);setGoal(next?String(next.target):"");
        }}>
          <option value="">Create a new Water habit</option>
          {options.map(h=><option value={h.id} key={h.id}>{h.name} · {h.target} {h.unit}</option>)}
        </select>
      </label>
      <p className="muted small">Choose a daily minimum habit measured in water units. The habit and tracker share one daily total and goal.</p>
      <label className="field">Daily goal ({selected?.unit??unit})
        <input className="input" required inputMode="decimal" type="number" min="0.01" step="0.01" value={goal} onChange={e=>setGoal(e.target.value)}/>
      </label>
      <label className="field">When a challenge links this habit
        <select className="input" value={separate?"separate":"challenge"} onChange={e=>setSeparate(e.target.value==="separate")}>
          <option value="challenge">Use the challenge goal</option>
          <option value="separate">Keep goals separate</option>
        </select>
      </label>
      <p className="small muted">{separate?"Challenge scores the same water total against its own goal.":"The challenge goal takes priority until it ends or pauses. Your daily goal stays saved."}</p>
      <strong>Quick adds · {unit}</strong>
      {presets.map((p,i)=><div className={css.preset} key={i}>
        <input className="input" aria-label={`Preset ${i+1} name`} placeholder="Bottle name" maxLength={24} value={p.name}
          onChange={e=>setPresets(presets.map((x,j)=>i===j?{...p,name:e.target.value}:x))}/>
        <input className="input" aria-label={`Preset ${i+1} amount in ${unit}`} inputMode="decimal" required type="number" min="0.01" step="any" value={p.amount}
          onChange={e=>setPresets(presets.map((x,j)=>i===j?{...p,amount:e.target.value,ml:Number(e.target.value)*mlPerUnit(unit)}:x))}/>
        <button className="btn" type="button" aria-label={`Remove preset ${i+1}`} onClick={()=>setPresets(presets.filter((_,j)=>i!==j))}>×</button>
      </div>)}
      <button className="btn" type="button" onClick={()=>setPresets([...presets,{name:"",amount:"",ml:0}])}>+ Add preset</button>
      <label className={css.check}><input type="checkbox" checked={reminders} onChange={e=>setReminders(e.target.checked)}/> In-app water reminders</label>
      <p className="small muted">Between 6 AM and 10 PM, show a reminder when you fall behind your daily pace. No overnight catch-up.</p>
      {error && <p className="error-text" role="alert">{error}</p>}
      <button className="btn btn-primary" type="submit">{busy?"Saving…":"Save water settings"}</button>
      <button className="btn" type="button" onClick={cancel}>Cancel</button>
    </fieldset>
  </form>;
}
