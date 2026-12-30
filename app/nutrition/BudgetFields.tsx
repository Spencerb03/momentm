import { useState } from "react";
import { weekdayOrder } from "@/lib/dates";
import { calorieSchedule, macros, type Goal, type WeeklyPlan } from "@/lib/nutrition";
import styles from "./nutrition.module.css";
import css from "./week.module.css";

export default function BudgetFields({goal}:{goal?:Goal}) {
  const [base,setBase] = useState(String(goal?.calories ?? ""));
  const [plan,setPlan] = useState<WeeklyPlan>(goal?.weekly_plan ?? {mode:"extra",days:[],bonus:500});
  const fixed = plan.mode==="average";
  const order = weekdayOrder().map(i=>(i+1)%7);
  const schedule = calorieSchedule(Number(base),plan);
  const total = schedule.reduce((a,b)=>a+b,0);
  const invalid = (fixed && plan.days.length===7) || (!!base && Math.min(...schedule)<1);
  return <>
    <label className="field">Calorie budget
      <select className="input" value={plan.mode} onChange={e=>setPlan({...plan,mode:e.target.value as WeeklyPlan["mode"]})}>
        <option value="extra">Daily target + extra days</option>
        <option value="average">Fixed weekly average</option>
      </select>
    </label>
    <label className="field">{fixed?"Average calories per day":"Daily calories"}
      <input className="input" name="calories" type="number" min="1" step="1" inputMode="numeric" required value={base} onChange={e=>setBase(e.target.value)}/>
    </label>
    <input type="hidden" name="weekly_plan" value={JSON.stringify(plan)}/>
    <div className="stack-tight">
      <strong>Higher-calorie days</strong>
      <div className={css.days} aria-label="Higher-calorie days">
        {order.map(i=><button type="button" key={i} aria-pressed={plan.days.includes(i)}
          onClick={()=>setPlan({...plan,days:plan.days.includes(i)?plan.days.filter(d=>d!==i):[...plan.days,i]})}>
          {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][i]}
        </button>)}
      </div>
      {plan.days.length>0 && <label className="field">Extra calories per selected day
        <input className="input" type="number" min="1" required step="1" inputMode="numeric" value={plan.bonus||""}
          onChange={e=>setPlan({...plan,bonus:Number(e.target.value)})}/>
      </label>}
      <p className="small muted">{fixed?"Extra calories come from the other days, keeping your weekly total fixed.":"Extra calories increase your weekly total. Leave all days off for the same goal every day."}</p>
      {invalid ? <p role="alert" className="error-text">Select fewer days or lower the extra calories.</p> :
        base && <div className={styles.portion} aria-live="polite">
          <strong>{total.toLocaleString()} cal per full week</strong>
          <p className="small">{Math.round(total/7).toLocaleString()} daily average</p>
          {!!plan.days.length && <p className="small">{Math.min(...schedule).toLocaleString()}–{Math.max(...schedule).toLocaleString()} cal per day</p>}
        </div>}
    </div>
    <div className={styles.factGrid}>
      {macros.map(({key,label}) => <label key={key} className="field">{label} (g)
        <input className="input" name={key} type="number" inputMode="decimal" min="0" step="any" required defaultValue={goal?.[key] ?? ""}/>
      </label>)}
    </div>
    <button className="btn btn-primary" disabled={invalid} type="submit">Save goals</button>
  </>;
}
