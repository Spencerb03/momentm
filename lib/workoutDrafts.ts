import type {Lift} from "./liveStrength";
import { planLabel } from "./workouts";
import type { WorkoutInput, PlannedWorkoutInput } from "./types";
import type { Content, Entry } from "./drafts";

export const activeId = "workout:active";
export const draftUrl = (id:string) => "/workouts?draft="+encodeURIComponent(id);
export type Clock = {
  start:number; paused:number; stopped:number|null; end:number|null;
  planned:number|null; planId?:string;
};
export type LogState = {
  lifts?:Lift[];
  w:WorkoutInput; durationText:string; distanceText:string; lapsText:string;
  timer:Clock|null;
};
export type PlanState = {
  activity:PlannedWorkoutInput["activity"]; setting:"indoor"|"outdoor";
  kind:"once"|"repeat";date:string;start:string;weekdays:number[];time:string;
  duration:string;distance:string;unit:PlannedWorkoutInput["distance_unit"];
  note:string; reminder:PlannedWorkoutInput["reminder"];
};
export type WorkoutFields = {
  initial:WorkoutInput; log:LogState; recordId:string; editId?:string;
};
export type PlanFields = {
  initial:PlannedWorkoutInput; plan:PlanState; recordId:string; editId?:string;
};
export function logState(w:WorkoutInput):LogState {
  return {w,durationText:String(w.duration_minutes),distanceText:w.distance?.toString()??"",lapsText:"",timer:null};
}
export function activeContent(w:WorkoutInput,planned:number|null,planId?:string):Content {
  const start=Date.now();
  const log=logState(w);
  log.timer={start,paused:0,stopped:null,end:null,planned,planId};
  return {category:"workout",title:planLabel(w),updated:new Date(start).toISOString(),
    fields:{initial:w,log,recordId:crypto.randomUUID()} satisfies WorkoutFields};
}
export function elapsed(t:Clock,now:number) {
  return Math.max(0,(t.end??t.stopped??now)-t.start-t.paused);
}
export function clockLabel(ms:number) {
  const n=Math.floor(ms/1000);
  return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,"0")).join(":");
}
export function planDay(p:PlanState) { return p.kind==="once"?p.date:p.start; }
export function pendingPlan(row:Entry) {
  return row.content?.category==="plan" ? (row.content.fields as PlanFields).plan : null;
}
