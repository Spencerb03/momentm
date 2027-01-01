"use client";

import { createContext, useContext, useEffect, useState } from "react";
import {mealUrl,type TemplateDraft,type MealDraft} from "@/app/nutrition/mealDraft";
import MoveMeal from "@/app/nutrition/MoveMeal";
import {draftUrl,planDay,type PlanFields,type WorkoutFields} from "@/lib/workoutDrafts";
import { journalSummary, journalUrl, legacyDraft, legacyKey } from "@/lib/journalDraft";
import { formatLongDate, todayKey } from "@/lib/dates";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import Card from "@/components/Card";
import ConfirmButton from "@/components/ui/ConfirmButton";
import { categories, DraftStore, type Entry, type Row } from "@/lib/drafts";
import styles from "./drafts.module.css";

type Snapshot = { store: DraftStore | null; entries: Entry[]; status: string };
const empty: Snapshot = {store:null, entries:[], status:"Checking account…"};
const Context = createContext<Snapshot & {discardTemplate:(row:Entry)=>boolean}>({...empty,discardTemplate:()=>false});
export const useDrafts = () => useContext(Context);

export function DraftProvider({children}: {children: React.ReactNode}) {
  const user = useAuth().session?.user.id;
  const [snapshot, set] = useState<Snapshot>(empty);
  useEffect(() => {
    if (!user) return;
    const store = new DraftStore(user, () => {
      const entries = [...store.entries.values()].filter(e => e.content || e.conflict || e.base !== e.revision);
      entries.sort((a,b) => (b.content?.updated ?? "").localeCompare(a.content?.updated ?? ""));
      set({store, entries, status:store.status});
    });
    store.start();
    window.addEventListener("storage",store.refreshTab);
    const events = ["online","pageshow","pagehide","focus"];
    events.forEach(name => window.addEventListener(name,store.sync));
    document.addEventListener("visibilitychange",store.sync);
    return () => {
      store.stop();
      window.removeEventListener("storage",store.refreshTab);
      events.forEach(name => window.removeEventListener(name,store.sync));
      document.removeEventListener("visibilitychange",store.sync);
    };
  },[user]);
  const active=snapshot.store?.user===user?snapshot:empty;
  const [undo,setUndo]=useState<{store:DraftStore;row:Entry}|null>(null);
  useEffect(()=>{
    if(!undo) return;
    const timer=setTimeout(()=>setUndo(null),10000);
    return ()=>clearTimeout(timer);
  },[undo]);
  function discardTemplate(row:Entry){
    const store=active.store;
    if(!store || !store.save(row.id,null,row.revision)) return false;
    setUndo({store,row});
    return true;
  }
  return <Context.Provider value={{...active,discardTemplate}}>{children}
    {undo && undo.store===active.store && <div className={styles.undo} role="status">
      Draft discarded
      <button className="btn btn-small" onClick={()=>{
        if(undo.store.save(undo.row.id,undo.row.content,null)) setUndo(null);
        else window.alert("Couldn’t restore this draft. Check Drafts for changes.");
      }}>Undo</button>
    </div>}
  </Context.Provider>;
}

export function DraftLink() {
  const {entries} = useDrafts();
  const count = entries.filter(e => e.content || e.conflict).length;
  return <Link className={styles.link} href="/drafts">
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M14 4H4v16h16V10M10 11l9-9 3 3-9 9-4 1z"/>
    </svg>
    Drafts{count > 0 && <span>{count}</span>} <span aria-hidden="true">›</span>
  </Link>;
}

function Version({row, compare = false}: {row: Row; compare?: boolean}) {
  if(row.content && !compare && (row.content.category==="habit" || row.content.category==="challenge")){
    const page=row.content.category==="habit"?"/habits":"/challenge";
    return <>
      <strong>{row.content.title}</strong>
      <small>{new Date(row.content.updated).toLocaleString()}</small>
      <Link className="btn btn-primary" href={page+"?draft="+encodeURIComponent(row.id)}>Resume</Link>
    </>;
  }
  if(row.content?.category==="recipe" || row.content?.category==="meal"){
    const data=row.content.fields as TemplateDraft;
    return <>
      <strong>{row.content.title}</strong>
      <small>{new Date(row.content.updated).toLocaleString()} · {data.items.length} {data.recipe?"ingredients · "+data.recipe.yieldCount+" servings":"foods"}</small>
      {compare?<details><summary>Review draft</summary>
        <pre className={styles.fields}>{JSON.stringify(data,(key,value)=>key==="photo"?"Photo attached":value,2)}</pre>
      </details>:<Link className="btn btn-primary" href={"/nutrition?draft="+encodeURIComponent(row.id)}>Resume</Link>}
    </>;
  }
  if(row.content?.category==="checkin" && !compare){
    const date=row.id.slice("checkin:".length);
    return <>
      <strong>{formatLongDate(date)}</strong>
      <small className="muted">Last reviewed {new Date(row.content.updated).toLocaleString()}</small>
      <Link className="btn btn-primary" href={`/today?date=${date}&review=1`}>Resume review</Link>
    </>;
  }
  if(row.content?.category==="food" && !compare){
    const data=row.content.fields as MealDraft;
    const names=data.items.map(i=>i.name);
    if(data.current && data.current.index==null) names.push(data.current.state?.facts.name||"Unfinished food");
    return <>
      <span>{data.meal} · {formatLongDate(data.date)}</span>
      <small className="muted">{names.join(", ")}</small>
      <Link className="btn btn-primary" href={mealUrl(data.date,data.meal)}>Resume</Link>
      <MoveMeal row={row}/>
    </>;
  }
  if (row.content && ["plan","workout"].includes(row.content.category) && !compare) {
    const fields=row.content.fields;
    const day=fields.plan?planDay((fields as PlanFields).plan):(fields as WorkoutFields).log?.w.workout_date;
    return <>
      <span>{row.content.title} {day && " · "+formatLongDate(day)}</span>
      <small className="muted">Edited {new Date(row.content.updated).toLocaleString()}</small>
      <Link className="btn btn-primary" href={draftUrl(row.id)}>Resume</Link>
    </>;
  }
  if (row.id.startsWith("journal:") && row.content) {
    const date = row.id.slice(8);
    return <>
      <span className="small muted">{formatLongDate(date)} · {journalSummary(row.content)}</span>
      {compare ? <details><summary>Review journal text</summary>
        <pre className={styles.fields}>{String(row.content.fields.body ?? "")}</pre>
      </details> : <Link className="btn btn-primary" href={journalUrl(date)}>Resume</Link>}
    </>;
  }
  return row.content ? <details>
    <summary>{row.content.title} · {new Date(row.content.updated).toLocaleString()}</summary>
    <pre className={styles.fields}>{JSON.stringify(row.content.fields,null,2)}</pre>
  </details> : <p>Removed</p>;
}

export default function Drafts() {
  const {store,entries,status,discardTemplate} = useDrafts();
  const [legacy] = useState(() => {
    try {
      return Object.keys(localStorage).filter(k => /^momentm\.journalDraft\.\d{4}-\d{2}-\d{2}$/.test(k))
        .map(k => k.slice(legacyKey("").length)).filter(d => d <= todayKey() && legacyDraft(d));
    } catch { return []; }
  });
  const pending = entries.some(e => e.base !== e.revision && !e.conflict);
  const active = entries.filter(e => e.content || e.conflict);
  return <>
    <Card title="Unfinished entries">
      {!active.length && <div className={styles.empty}>
        <strong>No drafts yet</strong>
        <p>As each form gets autosave, unfinished entries will appear here until you submit or discard them.</p>
      </div>}
      {active.map(e => <div key={e.id} className={styles.item}>
        {e.conflict ? <>
          <strong>Choose which version to keep</strong>
          {(["device","account"] as const).map(choice => <div key={choice}>
            <Version compare row={choice === "device" ? e : e.conflict!}/>
            <ConfirmButton small label={choice === "device" ? "Keep device version" : "Keep account version"}
              question="Replace the other version?" onConfirm={() => store?.resolve(e,choice)}/>
          </div>)}
        </> : e.content && <>
          <strong>{categories[e.content.category]}</strong>
          <Version row={e}/>
          <ConfirmButton danger small label="Discard" question="Discard this draft?"
            confirmLabel="Discard" onConfirm={() => {discardTemplate(e);}}/>
        </>}
      </div>)}
      <div className={styles.row}>
        <span role="status" className="small muted">{status}{pending && " · Changes pending"}</span>
        <button className="btn btn-small" onClick={store?.sync} disabled={!store}>Sync now</button>
      </div>
    </Card>
    {!!legacy.length && <Card title="Older drafts on this device">
      <p className="small muted">These predate account sync. Only import drafts you wrote.</p>
      {legacy.map(d => <div className={styles.row} key={d}>{formatLongDate(d)}
        <Link href={journalUrl(d)} className="btn btn-small">Review import</Link></div>)}
    </Card>}
    <Card title="Autosave by category">
      <p className="small muted">Entries save as drafts until you submit them. Draft plans stay off your synced calendar.</p>
      {Object.entries(categories).map(([id,label]) =>
        <div key={id} className={styles.row}><span>{label}</span>{["journal","workout","plan","food","recipe","meal","checkin","habit","challenge"].includes(id) ? <strong className="small">Active</strong> : <span className="badge">Coming soon</span>}</div>)}
    </Card>
  </>;
}

export function TodayDrafts({date}:{date:string}){
  const {entries,store}=useDrafts();
  const [dismissed,setDismissed]=useState("");
  const daily=entries.filter(e=>{
    if(!e.content || e.id==="workout:active") return false;
    if(e.id==="journal:"+date || e.id==="checkin:"+date) return true;
    if(e.content.category==="food") return e.content.fields.date===date;
    if(e.content.category==="workout") return (e.content.fields as WorkoutFields).log?.w?.workout_date===date;
    return false;
  });
  const signature=daily.map(e=>e.revision).sort().join(",");
  const key="momentm.dismissedDrafts."+store?.user;
  useEffect(()=>{
    try{
      const saved=localStorage.getItem(key);
      if(saved){
        const timer=setTimeout(()=>setDismissed(saved),0);
        return ()=>clearTimeout(timer);
      }
    }catch{/* Private storage may be unavailable. */}
  },[key]);
  if(!daily.length || dismissed===signature) return null;
  return <div className={styles.row}>
    <Link className={styles.link} href="/drafts">{daily.length} unfinished {daily.length===1?"entry":"entries"} today ›</Link>
    <button className="link-button small" onClick={()=>{
      setDismissed(signature);
      try{localStorage.setItem(key,signature);}catch{/* Dismiss for this visit. */}
    }}>Dismiss</button>
  </div>;
}
