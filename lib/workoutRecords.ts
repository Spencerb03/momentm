import type {Workout,DistanceUnit} from "./types";

export const activities={walk:"Walking",run:"Running",swim:"Swimming",cycle:"Cycling",strength:"Strength training"};
const meters={mi:1609.344,km:1000,yd:.9144,m:1};
const standard={"1 mile":meters.mi,"5K":5000,"10K":10000};
export const events:Record<string,Record<string,number>>={
  walk:standard,run:{...standard,"Half marathon":21097.5,Marathon:42195},
  swim:Object.fromEntries([50,100,200,500,1000,1650,5000].map(n=>[n+" yd",n*meters.yd])),
  cycle:Object.fromEntries([5,10,20,50,100].map(n=>[n+" mi",n*meters.mi]))
};
export const strengthLabels=["Workout volume","Weekly volume","Monthly volume","Workout reps","Workout sets"];
export const exerciseLabels=["Heaviest lift","Estimated one-rep max","Reps in a set","Set volume","Workout volume","Workout reps","Longest hold"];
export type ManualBest={id:string;event:string;achieved:string;value:number;unit:string};
type Best={name:string;day:string;value:number;unit:string};
export const exerciseGroup=(name:string)=>"Exercise · "+name.trim().replace(/\s+/g," ").toLowerCase();
function monday(day:string){
  const date=new Date(day+"T00:00:00Z");
  date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
  return date.toISOString().slice(0,10);
}

export function workoutRecords(rows:Workout[],schedule:Record<string,boolean>,manual:ManualBest[],year:string,today:string,
  units:{distance_unit:DistanceUnit;pool_unit:DistanceUnit;weight_unit:"lb"|"kg"}){
  const groups=new Map<string,Map<string,Best>>();
  const totals=new Map<string,number>();
  const inside=(day:string)=>day<=today && day.startsWith(year);
  const weight=units.weight_unit;
  const convert=(value:number,unit:string)=>unit===weight?value:unit==="kg"?value/.45359237:value*.45359237;
  const overall="General workouts",strength=activities.strength;
  function best(group:string,name:string,day:string,value:number,unit:string,period?:string){
    if(!(value>0) || !Number.isFinite(value))return;
    if(period){
      const key=JSON.stringify([group,name,period]);
      value+=(totals.get(key)??0);
      totals.set(key,value);
    }
    const bucket=groups.get(group)??new Map<string,Best>();
    groups.set(group,bucket);
    const prev=bucket.get(name);
    const faster=name.startsWith("Fastest ");
    if(!prev || (faster?value<prev.value:value>prev.value) || (value===prev.value && day<prev.day))
      bucket.set(name,{name,day,value,unit});
  }
  let streak=0;
  for(const day of Object.keys(schedule).sort().filter(inside)){
    streak=schedule[day]?streak+1:0;
    best(overall,"Scheduled workout streak",day,streak,"weeks");
  }
  for(const w of rows.filter(w=>inside(w.workout_date)).sort((a,b)=>a.workout_date.localeCompare(b.workout_date))){
    const day=w.workout_date,week=monday(day),month=day.slice(0,7),time=w.duration_minutes;
    const group=activities[w.activity]??w.activity;
    best(overall,"Longest workout",day,time,"min");
    best(overall,"Daily workout time",day,time,"min",day);
    best(overall,"Weekly workout time",day,time,"min",week);
    best(overall,"Monthly workout time",day,time,"min",month);
    best(overall,"Workouts in a week",day,1,"workouts",week);
    best(overall,"Workouts in a month",day,1,"workouts",month);
    best(group,"Longest duration",day,time,"min");
    if(w.distance && w.distance_unit){
      const unit=w.activity==="swim"?units.pool_unit:units.distance_unit;
      const m=w.distance*meters[w.distance_unit],dist=m/meters[unit];
      best(group,"Longest distance",day,dist,unit);
      best(group,"Weekly distance",day,dist,unit,week);
      best(group,"Monthly distance",day,dist,unit,month);
      for(const [event,target] of Object.entries(events[w.activity]??{})){
        if(Math.abs(m-target)<.00001)best(group,"Fastest "+event,day,time*60,"s");
      }
    }
    if(w.activity!=="strength")continue;
    for(const s of w.completed_sets??[]){
      const kgOrLb=convert(s.weight,s.unit),reps=s.reps*s.sets,volume=kgOrLb*reps;
      const ex=exerciseGroup(s.name);
      best(strength,strengthLabels[0],day,volume,weight,w.id);
      best(strength,strengthLabels[1],day,volume,weight,week);
      best(strength,strengthLabels[2],day,volume,weight,month);
      best(strength,strengthLabels[3],day,reps,"reps",w.id);
      best(strength,strengthLabels[4],day,s.sets,"sets",w.id);
      best(ex,exerciseLabels[0],day,kgOrLb,weight);
      // Epley estimate, limited to low-rep sets. A single is an actual lift.
      if(s.reps>=2 && s.reps<=10)best(ex,exerciseLabels[1],day,kgOrLb*(1+s.reps/30),weight);
      best(ex,exerciseLabels[2],day,s.reps,"reps");
      best(ex,exerciseLabels[3],day,kgOrLb*s.reps,weight);
      best(ex,exerciseLabels[4],day,volume,weight,w.id);
      best(ex,exerciseLabels[5],day,reps,"reps",w.id);
      best(ex,exerciseLabels[6],day,s.seconds??0,"s");
    }
  }
  for(const r of manual.filter(r=>inside(r.achieved))){
    const [group,name]=r.event.split("|");
    if(!group || !name)continue;
    const mass=r.unit==="kg" || r.unit==="lb";
    best(group,name,r.achieved,mass?convert(Number(r.value),r.unit):Number(r.value),mass?weight:r.unit);
  }
  return groups;
}
export function bestLabel(value:number,unit:string){
  if(unit==="s"){
    const h=Math.floor(value/3600),m=Math.floor(value%3600/60),s=Number((value%60).toFixed(2));
    return [h?h+" h":"",m?m+" min":"",s?s+" sec":""].filter(Boolean).join(" ");
  }
  if(unit==="min" && value>=60)return Math.floor(value/60)+" h"+(value%60?" "+value%60+" min":"");
  return value.toLocaleString(undefined,{maximumFractionDigits:2})+" "+unit;
}
