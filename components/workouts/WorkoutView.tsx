"use client";
import Link from "next/link";
import {useRouter,useSearchParams} from "next/navigation";
import {useState} from "react";
import {useDrafts} from "@/components/drafts/Drafts";
import {activeId,planDay,type PlanFields,type WorkoutFields} from "@/lib/workoutDrafts";
import {todayKey} from "@/lib/dates";
import {emptyWorkout} from "@/lib/workouts";
import {createWorkout,updateWorkout} from "@/lib/data/workouts";
import {createPlan,updatePlan} from "@/lib/data/schedule";
import WorkoutGenerator from "./WorkoutGenerator";
import WorkoutForm from "./WorkoutForm";
import PlanForm from "./PlanForm";
import WorkoutsManager from "./WorkoutsManager";
import type {Entry} from "@/lib/drafts";

export default function WorkoutView(){
  const id=useSearchParams().get("draft");
  const {entries,status}=useDrafts();
  if(!id) return <WorkoutsManager/>;
  const row=entries.find(e=>e.id===id);
  if(row?.conflict) return <Link className="btn" href="/drafts">Review conflicting drafts</Link>;
  if(!row?.content) return status==="Checking account…"?<p>Loading draft…</p>:
    <Link className="btn" href="/workouts">Back to workouts</Link>;
  return <Resume key={id} row={row}/>;
}

function Resume({row}:{row:Entry}){
  const router=useRouter();
  const close=()=>router.replace("/workouts");
  const {store}=useDrafts();
  const [logging,setLogging]=useState(false);
  const [initial]=useState(row);
  const data=initial.content!;
  if(data.category==="workout"){
    const {initial:w,editId,log}=data.fields as WorkoutFields;
    if(data.fields.generator) return <WorkoutGenerator resume={initial} onClose={close}
      onLog={async input=>{await createWorkout(input);}}/>;
    if(!log) return <Link href="/workouts">Back to workouts</Link>;
    return <WorkoutForm title={row.id===activeId?"Live workout":"Resume workout"} initial={w}
      resume={initial} editId={editId} submitLabel="Save workout" onCancel={close}
      onSubmit={async(input,id)=>{
        if(editId) await updateWorkout(editId,input);
        else await createWorkout(input,id);
        close();
      }}/>;
  }
  const {initial:plan,editId,plan:p}=data.fields as PlanFields;
  if(!p) return <Link href="/workouts">Back to workouts</Link>;
  const current=(row.content!.fields as PlanFields).plan;
  const past=planDay(current) && planDay(current)<todayKey() && (current.kind==="once"||!current.weekdays.length);
  if(logging) return <WorkoutForm title="Log completed workout" initial={{
    ...emptyWorkout(planDay(current)),activity:current.activity,duration_minutes:Number(current.duration)||30,
    setting:current.activity==="cycle"?current.setting:null,notes:current.note||null,distance:Number(current.distance)||null,distance_unit:current.unit??null
  }} submitLabel="Save workout" onCancel={close} onSubmit={async(input,id)=>{
    await createWorkout(input,id);
    store?.save(row.id,null,row.revision);
    close();
  }}/>;
  return <>
    {past && <div className="card"><p>This date has passed. Choose a new date below or log a completed workout.</p>
      <button className="btn" onClick={()=>setLogging(true)}>Log as completed</button>
    </div>}
    <PlanForm title="Resume workout plan" initial={plan} resume={initial} editId={editId} favorites={[]}
      onCancel={close} onSubmit={async(input,id)=>{
        if(editId) await updatePlan(editId,input);
        else await createPlan(input,id);
        close();
      }}/>
  </>;
}
