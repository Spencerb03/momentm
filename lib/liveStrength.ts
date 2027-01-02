import type {SetGroup} from "./types";

export type LiftRow={weight:string;reps:string;done:boolean;previous?:string;edited?:boolean};
export type Lift={id:string;name:string;unit:"lb"|"kg";paired:boolean;timed?:boolean;body?:boolean;note?:string;rows:LiftRow[];independent?:boolean;collapsed?:boolean};
export const blankRow=():LiftRow=>({weight:"",reps:"",done:false});
export function validSet(row:LiftRow){
  const reps=Number(row.reps),weight=Number(row.weight);
  return /^\d+$/.test(row.reps) && reps>0 && reps<=99999 &&
    (row.weight==="" || /^(?:\d+\.?\d*|\.\d+)$/.test(row.weight)) && weight>=0 && weight<=49999;
}
export function editSet(lift:Lift,index:number,field:"weight"|"reps",value:string):Lift{
  return {...lift,rows:lift.rows.map((r,i)=>{
    if(i===index)return {...r,[field]:value,edited:true};
    if(i>index && !lift.independent && !r.edited && !r.done && !r.previous)return {...r,[field]:value};
    return r;
  })};
}
export function completed(lifts:Lift[]):SetGroup[]{
  return lifts.flatMap(l=>l.rows.filter(r=>r.done && validSet(r)).map(r=>({
    name:l.name,sets:1,reps:l.timed?0:Number(r.reps),...(l.timed?{seconds:Number(r.reps)}:{}),weight:Number(r.weight)*(l.paired?2:1),unit:l.unit
  })));
}
export function priorRows(groups:SetGroup[],unit:Lift["unit"],paired:boolean):LiftRow[]{
  return groups.flatMap(s=>{
    if(s.seconds || !s.reps)return [];
    const weight=Number((s.weight*(unit===s.unit?1:unit==="kg"?.45359237:1/.45359237)/(paired?2:1)).toFixed(2));
    return Array.from({length:s.sets},()=>({weight:String(weight),reps:String(s.reps),done:false,previous:weight+" × "+s.reps}));
  });
}
