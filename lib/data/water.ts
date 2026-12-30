import { waterGoal } from "@/lib/water";
import { supabase } from "@/lib/supabase";
import { listChallenges, listPauses } from "./challenges";
import { endDate, isPausedOn } from "@/lib/challenges";
import { habitOn } from "@/lib/habits";
import type { Habit } from "@/lib/types";

export async function waterHistory(habit:Habit) {
  if (!supabase) throw new Error("Sign in to view water history.");
  const [challenges,pauses,requirements]=await Promise.all([
    listChallenges(),listPauses(),supabase.from("challenge_requirements")
      .select("challenge_id,target").eq("habit_id",habit.id).order("sort_order")
  ]);
  if (requirements.error) throw new Error(requirements.error.message);
  const windows=challenges.flatMap(c=>{
    const target=requirements.data.find(r=>r.challenge_id===c.id && r.target!=null)?.target;
    if (target==null) return [];
    const breaks=pauses.filter(p=>p.challenge_id===c.id);
    const end=endDate(c,breaks);
    return [{start:c.start_date,end:c.ended_on && c.ended_on<end?c.ended_on:end,breaks,target:Number(target)}];
  });
  const values=new Map<string,number>();
  for(let offset=0;;offset+=500) {
    const {data,error}=await supabase.from("habit_logs").select("log_date,value")
      .eq("habit_id",habit.id).order("log_date").range(offset,offset+499);
    if(error) throw new Error(error.message);
    data.forEach(row=>values.set(row.log_date,Number(row.value)));
    if(data.length<500)break;
  }
  return {values,windows};
}

export type WaterHistory=Awaited<ReturnType<typeof waterHistory>>;
export function waterTarget(h:Habit,history:WaterHistory,date:string,separate:boolean) {
  const challenge=history.windows.find(w=>date>=w.start && date<=w.end && !isPausedOn(date,w.breaks));
  return {goal:waterGoal(habitOn(h,date).target,challenge?.target,separate), challenge:challenge?.target};
}
