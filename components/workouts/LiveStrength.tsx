"use client";
import {useEffect,useState} from "react";
import {usePrefs} from "@/lib/prefsStore";
import {listWorkouts} from "@/lib/data/workouts";
import {blankRow,completed,editSet,priorRows,validSet,type Lift} from "@/lib/liveStrength";
import type {SetGroup} from "@/lib/types";
import ConfirmButton from "@/components/ui/ConfirmButton";
import css from "./strength.module.css";

const common=["Barbell bench press","Squat","Deadlift","Dumbbell bench press","Dumbbell curl","Lat pulldown","Shoulder press","Leg press","Seated cable row","Triceps pushdown","Pull-up","Push-up"];
export default function LiveStrength({lifts,change,date}:{lifts:Lift[];change:(value:Lift[])=>void;date:string}){
  const unit=usePrefs().weight_unit;
  const [recent,setRecent]=useState<Map<string,SetGroup[]>>(new Map());
  const [message,setMessage]=useState("");
  const [adding,setAdding]=useState(!lifts.length);
  const [query,setQuery]=useState("");
  const [paired,setPaired]=useState(false);
  const [step,setStep]=useState(unit==="kg"?2.5:5);
  const [focus,setFocus]=useState("");
  useEffect(()=>{
    let active=true;
    listWorkouts().then(rows=>{
      if(!active)return;
      const seen=new Map<string,SetGroup[]>();
      for(const w of rows){
        if(w.activity!=="strength" || w.workout_date>date)continue;
        const sets=w.completed_sets??[];
        for(const s of sets){
          const key=s.name.trim().toLowerCase();
          if(!seen.has(key))seen.set(key,sets.filter(x=>x.name.trim().toLowerCase()===key));
        }
      }
      setRecent(seen);
    }).catch(()=>{if(active)setMessage("History unavailable. You can still enter sets.");});
    return ()=>{active=false;};
  },[date]);
  const done=completed(lifts);
  const volume=done.reduce((sum,s)=>sum+s.weight*s.reps*(s.unit===unit?1:unit==="kg"?.45359237:1/.45359237),0);
  const names=new Map(common.map(n=>[n.toLowerCase(),n]));
  const choices=new Map([...Array.from(recent,([k,v])=>[k,v[0].name] as const),...names]);
  const search=query.trim().toLowerCase();
  function add(name:string){
    const rows=priorRows(recent.get(name.toLowerCase())??[],unit,paired);
    change([...lifts,{id:crypto.randomUUID(),name,unit,paired,rows:rows.length?rows:[blankRow(),blankRow(),blankRow()]}]);
    setAdding(false);setQuery("");setPaired(false);setFocus("");
  }
  return <div className={css.stack}>
    <div className={css.summary} aria-live="polite">
      <div><small>Volume</small><strong>{volume.toLocaleString(undefined,{maximumFractionDigits:1})} {unit}</strong></div>
      <div><small>Sets</small><strong>{done.length} / {lifts.reduce((n,l)=>n+l.rows.length,0)}</strong></div>
      <div><small>Reps</small><strong>{done.reduce((n,s)=>n+s.reps,0)}</strong></div>
    </div>
    {lifts.map((lift,index)=>{
      const {rows,id,name}=lift;
      const count=rows.filter(r=>r.done).length;
      function update(patch:Partial<Lift>){change(lifts.map(l=>l.id===id?{...l,...patch}:l));}
      function move(by:number){
        const next=lifts.slice();next.splice(index,1);next.splice(index+by,0,lift);change(next);
      }
      return <section className={css.exercise} key={id}>
        <button type="button" className={css.heading} aria-expanded={!lift.collapsed} onClick={()=>update({collapsed:!lift.collapsed})}>
          <strong>{name}</strong><span>{count}/{rows.length} {lift.collapsed?"＋":"−"}</span>
        </button>
        {!lift.collapsed && <>
          <div className={css.row}><small>Set</small><small>Previous</small><small>{lift.unit}{lift.paired?" each":""}</small><small>Reps</small><small>Done</small></div>
          {rows.map((r,i)=>{
            const label=name+" set "+(i+1);
            const selected=focus===id+i;
            return <div key={i} className={css.set} data-done={r.done}>
              <div className={css.row}>
                <b>{i+1}</b><small>{r.previous??"—"}</small>
                {(["weight","reps"] as const).map(field=><input key={field} className="input" aria-label={label+" "+field}
                  inputMode={field==="weight"?"decimal":"numeric"} placeholder={field==="weight"?"BW":"–"}
                  readOnly={r.done} value={r[field]} onFocus={e=>{if(!r.done){setFocus(id+i);e.target.select();}}}
                  onChange={e=>update(editSet(lift,i,field,e.target.value.replace(",",".")))}/>)}
                <button type="button" className={css.check} aria-label={label+" complete"} aria-pressed={r.done} disabled={!validSet(r)}
                  onClick={()=>{
                    const next=rows.map((s,j)=>i===j?{...s,done:!s.done,edited:true}:s);
                    setFocus("");update({rows:next,collapsed:next.every(s=>s.done)});
                  }}>{r.done?"✓":"○"}</button>
              </div>
              {selected && !r.done && <div className={css.tools}>
                {[-1,1].map(dir=><button type="button" className="btn btn-small" key={dir} onClick={()=>{
                  const value=Math.max(0,(Number(r.weight)||0)+dir*step);
                  update(editSet(lift,i,"weight",String(Number(value.toFixed(2)))));
                }}>{dir<0?"−":"+"}{step}</button>)}
                <select className="input" aria-label="Weight increment" value={step} onChange={e=>setStep(Number(e.target.value))}>
                  {[1,2.5,5,10].map(n=><option key={n} value={n}>{n} {lift.unit}</option>)}
                </select>
                {rows.length>1 && <button className="link-button small" type="button" onClick={()=>{update({rows:rows.filter((_,j)=>j!==i)});setFocus("");}}>Remove set</button>}
              </div>}
            </div>;
          })}
          <div className={css.tools}>
            <button type="button" className="btn btn-small" onClick={()=>{const last=rows[rows.length-1];update({rows:[...rows,{weight:last.weight,reps:last.reps,done:false}]});}}>+ Add set</button>
            <details><summary>Options</summary>
              <label><input type="checkbox" checked={!lift.independent} onChange={e=>update({independent:!e.target.checked})}/> Fill untouched blank sets</label>
              <div className={css.tools}>
                {index>0 && <button type="button" className="link-button" onClick={()=>move(-1)}>Move up</button>}
                {index<lifts.length-1 && <button type="button" className="link-button" onClick={()=>move(1)}>Move down</button>}
                <ConfirmButton label="Remove" question={"Remove "+name+" and its sets?"} danger small onConfirm={()=>change(lifts.filter(l=>l.id!==id))}/>
              </div>
            </details>
          </div>
        </>}
      </section>;
    })}
    {adding?<div className={css.exercise}>
      <strong>Add exercise</strong>
      <input className="input" type="search" aria-label="Exercise name" placeholder="Search or enter a custom name" maxLength={60} value={query}
        onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(search)add(query.trim());}}}/>
      <label className="small"><input type="checkbox" checked={paired} onChange={e=>setPaired(e.target.checked)}/> Two dumbbells · enter weight per hand</label>
      {search && !choices.has(search) && <button type="button" className="btn" onClick={()=>add(query.trim())}>Add “{query.trim()}”</button>}
      <div className={css.choices}>{Array.from(choices).filter(([k])=>k.includes(search)).map(([k,n])=>
        <button type="button" key={k} onClick={()=>add(n)}>{n}<small>{recent.has(k)?"Recent +":"+"}</small></button>)}</div>
      {message && <small>{message}</small>}
      <button type="button" className="link-button" onClick={()=>setAdding(false)}>Close list</button>
    </div>:<button type="button" className="btn btn-primary" onClick={()=>setAdding(true)}>+ Add exercise</button>}
    <small className="muted">Blank weight means bodyweight. Paired loads save as combined weight. Check each finished set. Tap a check to edit it.</small>
    <details className={css.preview}><summary>Coming next</summary>
      <p>Saved routines · Repeat workout · Generated sessions · Full exercise library</p>
      <p>Set types · Supersets · Effort ratings · Live records · Progression suggestions</p>
    </details>
  </div>;
}
