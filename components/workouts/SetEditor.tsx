import Link from "next/link";
import type {SetGroup} from "@/lib/types";
import {usePrefs} from "@/lib/prefsStore";

export default function SetEditor({rows,change}:{rows:SetGroup[];change:(rows:SetGroup[])=>void}){
  const unit=usePrefs().weight_unit;
  return <div className="stack-tight">
    <strong>Completed sets</strong>
    <small className="muted">Optional. Group identical sets together. Leave weight blank for bodyweight.</small>
    {rows.map((row,i)=>{
      const patch=(changes:Partial<SetGroup>)=>change(rows.map((s,j)=>j===i?{...s,...changes}:s));
      return <div key={i} className="card stack-tight">
        <label className="field">Exercise<input className="input" maxLength={60} value={row.name} placeholder="Bench press" onChange={e=>patch({name:e.target.value})}/></label>
        <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>
          {(["sets","reps","weight","seconds"] as const).map((field,j)=><label key={field} className="field">
            {["Sets","Reps per set","Weight per rep","Hold (sec/set)"][j]}
            <input className="input" type="number" inputMode={j===2?"decimal":"numeric"} min={j===0?1:0} step={j===2?"any":1} value={row[field]||""} onChange={e=>patch({[field]:Number(e.target.value)})}/>
          </label>)}
        </div>
        <div className="row-actions">
          <select className="input" style={{width:85}} aria-label="Weight unit" value={row.unit} onChange={e=>patch({unit:e.target.value as SetGroup["unit"]})}><option>lb</option><option>kg</option></select>
          <small>{Number((row.sets*row.reps*row.weight).toFixed(2))} {row.unit} total</small>
          <button type="button" className="link-button" onClick={()=>change(rows.filter((_,j)=>j!==i))}>Remove</button>
        </div>
      </div>;
    })}
    <div className="row-actions">
      <button type="button" className="btn" onClick={()=>change([...rows,{name:"",sets:1,reps:0,weight:0,unit}])}>Add exercise</button>
      <Link className="link-button" href="/achievements#records">Personal records</Link>
    </div>
  </div>;
}
