"use client";

import {useAwards} from "@/components/Awards";
import {addDays,todayKey} from "@/lib/dates";
import {extraFacts,extraTotal,macros,meals,totals,type Food} from "@/lib/nutrition";
import {usePrefs} from "@/lib/prefsStore";
import {mlPerUnit} from "@/lib/water";
import styles from "./awards.module.css";

const fmt=(n:number)=>n.toLocaleString(undefined,{maximumFractionDigits:1});
const ratio=(n:number,d:number)=>d?fmt(n/d):"—";
const rate=(n:number,d:number)=>d?Math.round(n*100/d)+"%":"—";
const nutrients=[{key:"calories",label:"Calories",unit:"kcal"},...macros.map(m=>({...m,unit:"g"}))] as const;

function Section({name,rows,columns,note}:{name:string;rows:string[][];columns?:string[];note:string}){
  return <details className="card">
    <summary>{name}</summary>
    <table className={styles.nutrition}>
      {columns && <thead><tr>{columns.map(c=><th key={c}>{c}</th>)}</tr></thead>}
      <tbody>{rows.map(([label,...values])=><tr key={label}><th scope="row">{label}</th>
        {values.map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody>
    </table>
    <small className="muted">{note}</small>
  </details>;
}

export default function NutritionStats({food,start,end}:{food:Food[];start:string;end:string}){
  const {metrics}=useAwards();
  const unit=usePrefs().hydration_unit;
  if(!metrics?.nutrition)return <p>Nutrition tracking needs the Phase 5 database update.</p>;
  const today=todayKey(),last=end>today?today:end;
  const inside=(date:string)=>date>=start && date<=last;
  function streak(dates:string[]){
    const days=new Set(dates);
    let day=last,n=0;
    if(day===today && !days.has(day))day=addDays(day,-1);
    while(days.has(day)){n++;day=addDays(day,-1);}
    return String(n);
  }
  const categories=new Map<string,Set<string>>();
  const counts=new Map<string,number>();
  for(const f of food){
    const slots=categories.get(f.log_date)??new Set<string>();
    categories.set(f.log_date,slots.add(f.meal));
    const name=f.name.trim().toLowerCase();
    counts.set(name,(counts.get(name)??0)+1);
  }
  const top=[...counts].sort((a,b)=>b[1]-a[1])[0];
  const frequent=food.find(f=>f.name.trim().toLowerCase()===top?.[0]);
  const days=categories.size;
  const slots=[...categories.values()].reduce((n,set)=>n+set.size,0);
  const logged=[...categories].filter(([,set])=>set.size>=2).map(([date])=>date);
  const goals=Object.entries(metrics.foodGoals??{}).filter(([date])=>inside(date));
  const perfect=goals.filter(([,hits])=>hits.every(Boolean)).map(([date])=>date);
  const sum=totals(food);
  const water=Object.entries(metrics.water??{}).filter(([date])=>inside(date));
  const hydrated=water.filter(([,row])=>row[0]).map(([date])=>date);
  const amounts=water.flatMap(([,row])=>row[1]==null?[]:[row[1]/mlPerUnit(unit)]);
  const totalWater=amounts.reduce((a,b)=>a+b,0);
  const mealRows=meals.map(meal=>{
    const items=food.filter(f=>f.meal===meal);
    const count=new Set(items.map(f=>f.log_date)).size;
    const mealSum=totals(items);
    return [meal,...nutrients.map(({key})=>ratio(mealSum[key],count))];
  });
  return <section className="stack-tight">
    <h2>Nutrition</h2>
    <Section name="General nutrition" rows={[
      ["Days with food logged",String(days)],["Meals including snacks",String(slots)],
      ["Days with snacks",String([...categories.values()].filter(set=>set.has("Snacks")).length)],
      ["Meals per logged day",ratio(slots,days)],["Perfect nutrition days",String(perfect.length)],
      ["All goals met",rate(perfect.length,goals.length)],["Food logging streak",streak(logged)+" days"],
      ["Perfect nutrition streak",streak(perfect)+" days"],["Most logged food",frequent?.name??"—"]
    ]} note="Each category counts once a day. Food streaks require two categories. Streaks end at the selected date and stay within the selected period."/>
    <Section name="Calories and nutrients" columns={["Nutrient","Total","Daily avg."]} rows={[
      ...nutrients.map(({label,key,unit})=>[label+" ("+unit+")",days?fmt(sum[key]):"—",ratio(sum[key],days)]),
      ...extraFacts.map(({label,key,unit})=>{
        const {total,partial}=extraTotal(food,key);
        const known=new Set(food.filter(f=>f[key]!=null).map(f=>f.log_date)).size;
        const mark=partial?"*":"";
        return [label+" ("+unit+")",total==null?"—":fmt(total)+mark,total==null?"—":ratio(total,known)+mark];
      })
    ]} note="Averages include days with reported values. * Partial data. A dash means no data."/>
    <Section name="Nutrition goals" columns={["Goal","Met","Rate","Streak"]} rows={nutrients.map(({label},i)=>{
      const dates=goals.filter(([,hits])=>hits[i]).map(([date])=>date);
      return [label,dates.length+"/"+goals.length,rate(dates.length,goals.length),streak(dates)];
    })} note="Based on logged days with goals. Protein is a minimum. Calories, carbs and fat are limits. Streaks are in days."/>
    <Section name="Hydration" rows={[
      ["Total water",amounts.length?fmt(totalWater)+" "+unit:"—"],
      ["Daily average",amounts.length?ratio(totalWater,amounts.length)+" "+unit:"—"],
      ["Days on goal",hydrated.length+"/"+water.length],["Goal completion",rate(hydrated.length,water.length)],
      ["Hydration streak",streak(hydrated)+" days"]
    ]} note="Volume averages use measured days. Goal completion includes all scheduled hydration days."/>
    <Section name="Meal breakdown" columns={["Meal","kcal","P","C","F"]} rows={mealRows}
      note="Average per logged meal. P, C and F are grams of protein, carbs and fat."/>
  </section>;
}
