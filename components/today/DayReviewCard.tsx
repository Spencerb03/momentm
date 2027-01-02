"use client";

import {useEffect,useRef,useState,type ReactNode} from "react";
import Link from "next/link";
import {useNutrition} from "@/components/NutritionProvider";
import {useAuth} from "@/components/auth/AuthProvider";
import {useDrafts} from "@/components/drafts/Drafts";
import {draftId} from "@/lib/drafts";
import {finishDay,getReview,reopenDay,reviewError} from "@/lib/data/reviews";
import {getEntry} from "@/lib/data/journal";
import {loadSchedule,type Schedule} from "@/lib/data/schedule";
import type {ActiveChallenge} from "@/lib/data/challenges";
import {endDate,isPausedOn,requirementMet,requirementOn} from "@/lib/challenges";
import {formatDayLabel,formatTimestamp,todayKey,toDateKey} from "@/lib/dates";
import {reviewHabits,reviewHighlight} from "@/lib/review";
import {usePrefs} from "@/lib/prefsStore";
import {useLayout} from "@/lib/layoutStore";
import {occurrencesOn} from "@/lib/schedule";
import {planLabel} from "@/lib/workouts";
import {totals} from "@/lib/nutrition";
import {MOODS} from "@/lib/journal";
import {mlPerUnit,roundWater,waterDefaults} from "@/lib/water";
import type {Credit} from "@/lib/workoutCredit";
import type {DayReview,Habit,HabitLog,Workout,JournalEntry} from "@/lib/types";
import css from "./review.module.css";

export function YesterdayReview({date,onResume}:{date:string;onResume:()=>void}){
  const {session}=useAuth();
  const {entries}=useDrafts();
  const key="momentm.review.dismiss."+session!.user.id;
  const [show,setShow]=useState(false);
  const pending=entries.some(e=>e.id===draftId("checkin",date)&&e.content);
  useEffect(()=>{
    let live=true;
    if(date<toDateKey(new Date(session!.user.created_at))) return;
    getReview(date).then(r=>{
      if(live) setShow(!r && localStorage.getItem(key)!==date);
    }).catch(()=>{});
    return ()=>{live=false;};
  },[date,key,session]);
  if(!show) return null;
  return <div className={css.notice}>
    <button className="link-button small" onClick={onResume}>{pending?"Resume yesterday’s review":"Review yesterday"} ›</button>
    <button className="link-button small" onClick={()=>{setShow(false);localStorage.setItem(key,date);}}>Dismiss</button>
  </div>;
}

type Props={
  date:string;daily:Habit[];allHabits:Habit[];logs:HabitLog[];credit:Credit;
  challenge:ActiveChallenge|null;workouts:Workout[];waterId?:string;
  onChange:(id:string,value:number)=>Promise<void>;onJournal:()=>void;
  ready:boolean;sourceError:string;autoOpen:boolean;onClose:()=>void;
};
type Goal={id:string;name:string;detail:string;met:boolean;action?:ReactNode;counts?:boolean};
type Progress={scroll:number;expanded:boolean;amounts:Record<string,string>};

export default function DayReviewCard(props:Props){
  const {date,daily,logs,credit,challenge,workouts,allHabits}=props;
  const today=todayKey();
  const {reviewTime}=useLayout();
  const prefs=usePrefs();
  const nutrition=useNutrition();
  const refreshNutrition=nutrition.refresh;
  const {store,entries,status}=useDrafts();
  const id=draftId("checkin",date);
  const row=entries.find(e=>e.id===id);
  const progress=row?.content?.fields as Progress|undefined;
  const [clock,setClock]=useState(()=>new Date().toTimeString().slice(0,5));
  const [review,setReview]=useState<DayReview|null>(null);
  const [open,setOpen]=useState(props.autoOpen);
  const [busy,setBusy]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const [summary,setSummary]=useState(false);
  const [error,setError]=useState("");
  const [loadError,setLoadError]=useState("");
  const [retry,setRetry]=useState(0);
  const [info,setInfo]=useState<{schedule:Schedule;journal:JournalEntry|null}>();
  const dialog=useRef<HTMLDialogElement>(null);
  const restored=useRef(false);
  const touched=useRef(false);

  useEffect(()=>{
    const tick=()=>setClock(new Date().toTimeString().slice(0,5));
    const timer=setInterval(tick,30000);
    document.addEventListener("visibilitychange",tick);
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",tick);};
  },[]);
  useEffect(()=>{
    let live=true;
    function refresh(){
      if(document.hidden) return;
      if(open){
        window.dispatchEvent(new Event("momentm:review-refresh"));
        if(navigator.onLine)refreshNutrition();
      }
      const load=open ? Promise.all([getReview(date),loadSchedule(),getEntry(date)] as const)
        : Promise.all([getReview(date)] as const);
      load.then(([r,schedule,journal])=>{
        if(!live) return;
        setReview(r);
        if(schedule) setInfo({schedule,journal:journal??null});
        setLoadError("");
      }).catch(err=>{if(live)setLoadError(reviewError(err));});
    }
    refresh();
    document.addEventListener("visibilitychange",refresh);
    return ()=>{live=false;document.removeEventListener("visibilitychange",refresh);};
  },[date,open,retry,refreshNutrition]);
  useEffect(()=>{
    const el=dialog.current;
    if(!el || !open) return;
    el.showModal();
    return ()=>el.close();
  },[open]);
  const ready=!!info && !props.sourceError && props.ready && !nutrition.status && !!store && status!=="Checking account…" && !loadError;
  useEffect(()=>{
    if(!open || !ready || restored.current) return;
    const el=dialog.current;
    if(el) el.scrollTop=progress?.scroll??0;
    restored.current=true;
  },[open,ready,progress?.scroll]);

  function close(){
    if(busy)return;
    setOpen(false);setInfo(undefined);setSummary(false);setConfirm(false);
    restored.current=false;touched.current=false;
    props.onClose();
  }
  function remember(patch:Partial<Progress>={}){
    if(!store || review || !ready || busy || row?.conflict) return;
    const live=store.entries.get(id);
    if(live?.conflict) return;
    const previous=live?.content?.fields as Progress|undefined;
    if(previous && !Object.keys(patch).length && Math.abs(previous.scroll-(dialog.current?.scrollTop??0))<20)return;
    const fields={expanded:false,amounts:{},...previous,scroll:dialog.current?.scrollTop??0,...patch};
    if(JSON.stringify(fields)===JSON.stringify(previous)) return;
    const ok=store.save(id,{category:"checkin",title:formatDayLabel(date),fields,updated:new Date().toISOString()},
      live?.content?live.revision:null);
    if(!ok)setError("Couldn’t save review progress. Check Drafts.");
  }
  async function run(action:()=>Promise<void>){
    setError("");setBusy(true);
    try{await action();}catch(e){setError(reviewError(e as Error));}finally{setBusy(false);}
  }
  function quick(h:Habit,value:number){
    const amounts={...progress?.amounts};
    delete amounts[h.id];
    remember();
    void run(async()=>{
      await props.onChange(h.id,value);
      remember({amounts});
      setConfirm(false);
    });
  }
  const habits=reviewHabits(daily,logs,credit,date);
  const goals:Goal[]=[];
  for(const h of daily){
    const water=h.id===props.waterId;
    const met=habits.met.some(m=>m.id===h.id);
    const zero=habits.unconfirmedLimits.some(m=>m.id===h.id);
    const checkbox=h.tracking_type==="checkbox";
    const logged=Number(logs.find(l=>l.log_date===date&&l.habit_id===h.id)?.value??0);
    const earned=credit(h.id,date);
    const scale=water?mlPerUnit(h.unit)/mlPerUnit(prefs.hydration_unit)||1:1;
    const unit=water?prefs.hydration_unit:h.unit??"";
    const total=roundWater((logged+earned)*scale);
    const amount=progress?.amounts[h.id]??"";
    const preset=(prefs.water?.presets??waterDefaults(prefs.hydration_unit))[0];
    const detail=checkbox?(met?"Done":"Not checked"):zero?"Nothing logged":
      total+" / "+roundWater(h.target*scale)+" "+unit+(h.goal_direction==="at_most"?" limit":"");
    goals.push({id:h.id,name:water?"Water":h.name,met,detail,
      action:met?null:zero?<button className="btn btn-small" onClick={()=>quick(h,0)}>Stayed within limit</button>:
        checkbox?<button className="btn btn-small" onClick={()=>quick(h,1)}>Mark done</button>:
        <div className={css.inputs}>
          {water && preset && <button className="btn btn-small" onClick={()=>quick(h,roundWater(logged+preset.ml/(mlPerUnit(h.unit)||1)))}>
            + {roundWater(preset.ml/mlPerUnit(prefs.hydration_unit))} {unit}</button>}
          <input className="input" type="text" inputMode="decimal" placeholder="Total" aria-label={h.name+" total"}
            value={amount} onChange={e=>remember({amounts:{...progress?.amounts,[h.id]:e.target.value}})}/>
          <button className="btn btn-small" disabled={!/^\d+(\.\d+)?$/.test(amount)||Number(amount)<earned*scale}
            onClick={()=>quick(h,roundWater(Number(amount)/scale-earned))}>Set total</button>
        </div>});
  }
  if(info){
    const plans=occurrencesOn(info.schedule.plans,info.schedule.skips,workouts,date,today);
    for(const {plan,status} of plans) goals.push({id:plan.id,met:status==="done",name:planLabel(plan),
      detail:plan.note||"Scheduled workout",action:<Link className="link-button" href={`/workouts?day=${date}`} onClick={()=>remember()}>Open schedule</Link>});
    const extra=workouts.filter(w=>w.workout_date===date && !plans.some(p=>p.plan.activity===w.activity));
    for(const w of extra)goals.push({id:w.id,name:planLabel(w),detail:w.duration_minutes+" min logged",met:true,counts:false});
  }
  if(challenge){
    const c=challenge.challenge;
    if(date>=c.start_date && date<=endDate(c,challenge.pauses) && !isPausedOn(date,challenge.pauses)){
      for(const row of challenge.requirements){
        const req=requirementOn(row,date);
        const met=requirementMet(req,date,{...challenge,habits:allHabits,logs,credit,workouts});
        const linked=goals.find(g=>g.id===req.habit_id);
        if(linked && linked.met===met && (req.target==null || req.target===daily.find(h=>h.id===linked.id)?.target)){
          linked.detail+=" · Challenge";
          continue;
        }
        goals.push({id:req.id,name:req.label,detail:"Challenge",met,
          action:<Link href="/challenge" className="link-button" onClick={()=>remember()}>Open challenge</Link>});
      }
    }
  }
  const food=totals(nutrition.foods.filter(f=>f.log_date===date));
  goals.push({id:"food",name:"Nutrition",met:nutrition.qualifies(date),
    detail:`${nutrition.count(date)} of 4 meals · ${Math.round(food.calories)} cal · ${Math.round(food.protein)}g protein · ${Math.round(food.carbs)}g carbs · ${Math.round(food.fat)}g fat`,
    action:<Link className="link-button" href={`/nutrition?date=${date}`} onClick={()=>remember()}>View food log</Link>});
  const journal=info?.journal;
  goals.push({id:"journal",name:"Journal",met:!!journal,detail:journal?(journal.mood?MOODS[journal.mood-1]:"Entry saved"):
    entries.some(e=>e.id==="journal:"+date&&e.content)?"Unfinished draft":"No entry",
    action:<button className="link-button" onClick={()=>{remember();close();props.onJournal();}}>Open journal</button>});
  const pending=goals.filter(g=>!g.met);
  const hasUnapplied=Object.values(progress?.amounts??{}).some(v=>v.trim().length>0);
  const complete=goals.filter(g=>g.met);
  const total=goals.filter(g=>g.counts!==false).length;
  const count=total-pending.length;
  const percent=Math.round(100*count/total);
  function finish(){
    if(!ready || busy || row?.conflict) return;
    if(store?.entries.get(id)?.conflict){setError("Resolve the draft in Drafts first.");return;}
    if((pending.length || hasUnapplied) && !confirm){remember();setConfirm(true);return;}
    void run(async()=>{
      const result=await finishDay(date);
      setReview(result);setConfirm(false);setSummary(true);
      if(row?.content && !store!.save(id,null,row.revision))setError("Day finished. Review the remaining draft separately.");
      else void store!.sync();
      dialog.current?.scrollTo(0,0);
    });
  }
  function item(g:Goal){
    return <div className={css.item} key={g.id}>
      <div><strong>{g.met?"✓ ":""}{g.name}</strong><small>{g.detail}</small></div>
      {!review && g.action}
    </div>;
  }
  const highlight=!review && reviewHighlight(date,today,clock,reviewTime);
  return <>
    <button className={"btn review-trigger"+(highlight?" btn-primary nudge":"")} aria-haspopup="dialog"
      onClick={()=>setOpen(true)}>{review?"Day reviewed ✓":progress?"Resume review":date===today?"End-of-day review":"Review this day"}</button>
    {open && <dialog ref={dialog} className={css.sheet} aria-labelledby="review-heading"
      onCancel={e=>{e.preventDefault();close();}}
      onPointerDown={()=>{touched.current=true;}} onWheel={()=>{touched.current=true;}}
      onScroll={()=>{if(touched.current && restored.current) remember();}}>
      <header className={css.bar}>
        <h2 id="review-heading">{formatDayLabel(date)} · Review</h2>
        <button className="btn btn-icon" aria-label="Close review" disabled={busy} onClick={close}>×</button>
      </header>
      {error && <p role="alert" className="form-message">{error}</p>}
      {loadError || props.sourceError || nutrition.status && !nutrition.status.startsWith("Loading") ? <p role="alert">
        {loadError || props.sourceError || nutrition.status} <button className="btn" onClick={()=>{setRetry(n=>n+1);}}>Retry</button></p>:
      !ready?<p role="status">Loading your day…</p>:<>
        <div className={css.score}>
          <strong>{percent}%</strong>
          <div><b>{summary?(prefs.show_motivation?(pending.length?"You showed up today.":"Every goal met. Great work!"):"Day reviewed"):count+" of "+total+" goals met"}</b>
            <small>{summary?count+" of "+total+" goals met":"Nutrition counts after two meal categories. Mood is optional."}</small></div>
        </div>
        {row?.conflict?<Link className="link-button" href="/drafts">Resolve conflicting reviews in Drafts</Link>:
          progress && !review && <small className="muted" role="status">{row?.revision===row?.base?"Review draft saved":"Saved on device"} · Logged changes apply immediately</small>}
        {summary?<button className="btn btn-primary" onClick={close}>Done</button>:<>
          <fieldset className={css.group} disabled={busy||!!row?.conflict}>
            {pending.length>0 && <><h3>Remaining · {pending.length}</h3>{pending.map(item)}</>}
            {!!complete.length && <details open={!!progress?.expanded || !pending.length}>
              <summary onClick={e=>{if(!review && pending.length){e.preventDefault();remember({expanded:!progress?.expanded});}}}>Completed ({complete.length})</summary>
              {complete.map(item)}
            </details>}
          </fieldset>
          {review?<div className={css.bar}><small>Reviewed {formatTimestamp(review.reviewed_at)}</small>
            <button className="btn" disabled={busy} onClick={()=>run(async()=>{await reopenDay(date);setReview(null);})}>Reopen</button></div>:
          confirm?<div className={css.notice}>
            <p>{pending.length>0 && "Still incomplete — "+pending.map(g=>g.name).join(", ")+". "}
              {hasUnapplied && "Unapplied amounts will be discarded. "}Finish anyway?</p>
            <button className="btn" onClick={()=>setConfirm(false)}>Keep reviewing</button>
            <button className="btn btn-primary" disabled={busy} onClick={finish}>Finish anyway</button>
          </div>:<button className="btn btn-primary" disabled={busy||!!row?.conflict} onClick={finish}>{busy?"Saving…":"Finish day"}</button>}
        </>}
      </>}
    </dialog>}
  </>;
}
