"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import Image from "next/image";
import {supabase} from "@/lib/supabase";
import {blankRow,priorRows,type Lift} from "@/lib/liveStrength";
import {usePrefs} from "@/lib/prefsStore";
import type {SetGroup,Workout} from "@/lib/types";
import catalog from "./exercises.json";
import css from "./library.module.css";

type Item=typeof catalog[number];
type Saved={exercise_key:string;favorite:boolean;note:string;custom_name:string|null;muscle:string;equipment:string;tracking:string};
const formats=["Weight and reps","Two dumbbells","Bodyweight","Timed hold"];
const key=(s:string)=>s.trim().toLowerCase();
const normalize=(s:string)=>key(s).replace(/[^a-z0-9]/g,"");
const aliases:Record<string,string>={rdl:"romanian deadlift",ohp:"shoulder press",db:"dumbbell",bb:"barbell",bw:"body only",ez:"e-z",pecs:"chest",quads:"quadriceps",abs:"abdominals",bss:"bulgarian split squat"};
const values=(field:"equipment"|"muscle"|"category"|"level")=>[...new Set(catalog.map(x=>x[field]))].sort();
const muscles=values("muscle"),gear=values("equipment");
function format(item:Item){
  if(/^(side )?plank$|wall sit/i.test(item.name))return formats[3];
  if(item.equipment==="body only")return formats[2];
  if(item.equipment==="dumbbell" && /bench press|shoulder press|dumbbell curl|lateral raise|chest fly/i.test(item.name) && !/one.arm|single|alternat/i.test(item.name))return formats[1];
  return formats[0];
}
function Photo({path,alt=""}:{path:string;alt?:string}){
  const [failed,fail]=useState(false);
  return !path || failed?<span className={css.placeholder} aria-hidden>◆</span>:<Image unoptimized width={300} height={210} alt={alt} onError={()=>fail(true)}
    src={"https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/"+path.split("/").map(encodeURIComponent).join("/")}/>;
}
export default function ExerciseLibrary({close,add,workouts,date,starting=false}:{close:()=>void;add?:(items:Lift[])=>void;workouts:Workout[];date:string;starting?:boolean}){
  const dialog=useRef<HTMLDialogElement>(null);
  const list=useRef<HTMLDivElement>(null);
  const unit=usePrefs().weight_unit;
  const [saved,setSaved]=useState<Saved[]>([]);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const [query,search]=useState("");
  const [filters,filter]=useState<Record<string,string>>({});
  const [more,showMore]=useState(false);
  const [selected,select]=useState<Map<string,string>>(new Map());
  const [detail,open]=useState<Item>();
  const [creating,create]=useState(false);
  const [note,setNote]=useState("");
  const [mode,setMode]=useState("");
  const [limit,setLimit]=useState(40);
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    let alive=true;
    async function load(){
      const rows:Saved[]=[];
      if(supabase)for(let offset=0;;offset+=500){
        const {data,error}=await supabase.from("exercise_library").select("*").order("exercise_key").range(offset,offset+499);
        if(!alive)return;
        if(error){setError("Check your connection and library SQL to load personal exercises.");break;}
        rows.push(...data);
        if(data.length<500)break;
      }
      setSaved(rows);setBusy(false);
    }
    void load();
    return ()=>{alive=false;el.close();};
  },[]);
  const prefs=new Map(saved.map(r=>[r.exercise_key,r]));
  const history=new Map<string,SetGroup[]>();
  for(const w of workouts){
    if(w.activity!=="strength" || w.workout_date>date)continue;
    const sets=w.completed_sets??[];
    for(const s of sets)if(!history.has(key(s.name)))history.set(key(s.name),sets.filter(x=>key(x.name)===key(s.name)));
  }
  const items=new Map(catalog.map(x=>[key(x.name),x]));
  for(const [k,sets] of history)if(!items.has(k))items.set(k,{name:sets[0].name,alias:"",muscle:"Previous exercise",equipment:"other",level:"",category:"strength",secondary:[],images:[],instructions:[]});
  for(const r of saved)if(r.custom_name)items.set(r.exercise_key,{name:r.custom_name,muscle:r.muscle,equipment:r.equipment,alias:"",level:"",category:"strength",secondary:[],instructions:[],images:[]});
  const terms=key(query).split(/\s+/).map(t=>normalize(Object.hasOwn(aliases,t)?aliases[t]:t));
  const matches=[...items.entries()].filter(([k,x])=>{
    if(filters.muscle && x.muscle!==filters.muscle && !x.secondary.includes(filters.muscle))return false;
    if(filters.equipment && x.equipment!==filters.equipment || filters.level && x.level!==filters.level || filters.category && x.category!==filters.category)return false;
    if(filters.source==="Favorites" && !prefs.get(k)?.favorite || filters.source==="Performed" && !history.has(k) || filters.source==="Custom" && !prefs.get(k)?.custom_name)return false;
    const text=[k,x.alias,x.equipment,x.muscle,...x.secondary].map(normalize).join(" ");
    return terms.every(t=>text.includes(t));
  });
  const recent=[...history.keys()];
  const section=(k:string)=>prefs.get(k)?.favorite?"Favorites":history.has(k)?"Recent":"All exercises";
  const rank=(k:string)=>prefs.get(k)?.favorite?-1:history.has(k)?recent.indexOf(k):Infinity;
  matches.sort(([a],[b])=>rank(a)-rank(b)||a.localeCompare(b));
  function reset(){setLimit(40);list.current?.scrollTo(0,0);}
  function view(x:Item){
    const pref=prefs.get(key(x.name));
    setNote(pref?.note??"");setMode(selected.get(key(x.name))??pref?.tracking??format(x));open(x);
  }
  async function write(k:string,patch:Partial<Saved>){
    if(!supabase || busy)return false;
    setBusy(true);
    const {data,error}=await supabase.from("exercise_library").upsert({exercise_key:k,...patch},{onConflict:"user_id,exercise_key"}).select().single();
    setBusy(false);
    if(error){setError("Couldn’t save the exercise. Check your connection and the library SQL.");return false;}
    setError("");setSaved(old=>[...old.filter(r=>r.exercise_key!==k),data]);return true;
  }
  function choose(x:Item,tracking?:string){
    const k=key(x.name),next=new Map(selected);
    if(next.has(k) && !tracking)next.delete(k);
    else next.set(k,tracking??prefs.get(k)?.tracking??format(x));
    select(next);
  }
  function confirm(){
    add?.([...selected].map(([k,tracking])=>{
      const x=items.get(k)!,paired=tracking===formats[1],timed=tracking===formats[3],body=tracking===formats[2];
      const past=history.get(k)??[];
      const rows=timed?past.flatMap(s=>s.seconds?Array.from({length:s.sets},()=>({weight:"",reps:String(s.seconds),previous:s.seconds+" s",done:false})):[]):priorRows(body?past.filter(s=>!s.weight):past,unit,paired);
      return {id:crypto.randomUUID(),name:x.name,unit,paired,timed,body,note:prefs.get(k)?.note,rows:rows.length?rows:[blankRow(),blankRow(),blankRow()]};
    }));
    close();
  }
  function dropdown(field:string,label:string,options:string[]){
    return <select className="input" aria-label={label} value={filters[field]??""} onChange={e=>{filter({...filters,[field]:e.target.value});reset();}}>
      <option value="">{label}</option>{options.map(o=><option key={o}>{o}</option>)}</select>;
  }
  const k=detail?key(detail.name):"";
  return createPortal(<dialog ref={dialog} aria-label="Exercise library" className={css.modal} onCancel={close}>
    <div className={css.frame}>
      <header><button type="button" className="link-button" onClick={()=>{if(creating||detail){create(false);open(undefined);setError("");}else close();}}>{creating||detail?"‹ Back":"Close"}</button>
        <strong>{creating?"Custom exercise":detail?"Exercise details":"Exercise library"}</strong>
        {!creating&&!detail?<button className="link-button" type="button" onClick={()=>create(true)}>+ New</button>:<span/>}
      </header>
      {error && <small role="alert">{error}</small>}
      {creating?<form className={css.content} onSubmit={async e=>{
        e.preventDefault();
        const data=new FormData(e.currentTarget);
        const name=String(data.get("name")).trim(),id=key(name);
        if(!name || name.includes("|") || items.has(id) && items.get(id)?.muscle!=="Previous exercise"){setError("Choose a unique exercise name without a vertical bar.");return;}
        const tracking=String(data.get("tracking"));
        if(await write(id,{custom_name:name,muscle:String(data.get("muscle")),equipment:String(data.get("equipment")),tracking,note:String(data.get("note"))})){
          create(false);filter({});search(name);if(add)select(new Map(selected).set(id,tracking));setLimit(40);
        }
      }}>
        <label className="field">Name<input className="input" name="name" required maxLength={60} defaultValue={query}/></label>
        {([["muscle","Primary muscle",muscles],["equipment","Equipment",gear],["tracking","Tracking",formats]] as const).map(([field,label,options])=><label className="field" key={field}>{label}<select className="input" name={field} required defaultValue=""><option value="" disabled>Select</option>{options.map(o=><option key={o}>{o}</option>)}</select></label>)}
        <label className="field">Personal notes<textarea className="input" name="note" maxLength={500}/></label>
        <button className="btn btn-primary" disabled={busy}>Save exercise</button>
      </form>:detail?<div className={css.content}>
        <h2>{detail.name}</h2>
        <small>{detail.muscle} · {detail.equipment} · {detail.level||"Personal"}</small>
        {!!detail.secondary.length && <small>Also works {detail.secondary.join(", ")}</small>}
        <div className={css.photos}>{detail.images.map((path,i)=><Photo key={path} path={path} alt={detail.name+" position "+(i+1)}/>)}</div>
        {!!detail.instructions.length && <details><summary>Instructions</summary><ol>{detail.instructions.map((v,i)=><li key={i}>{v}</li>)}</ol></details>}
        <label className="field">Tracking<select className="input" value={mode} onChange={e=>setMode(e.target.value)}>{formats.map(v=><option key={v}>{v}</option>)}</select></label>
        <label className="field">Personal notes<textarea className="input" maxLength={500} value={note} placeholder="Seat position, grip or setup" onChange={e=>setNote(e.target.value)}/></label>
        <button className="btn" disabled={busy} onClick={async()=>{if(await write(k,{note,tracking:mode})){if(selected.has(k))choose(detail,mode);open(undefined);}}}>Save preferences</button>
        {add && <button className="btn btn-primary" disabled={busy} onClick={async()=>{
          if(note!==(prefs.get(k)?.note??"") && !await write(k,{note}))return;
          choose(detail,mode);open(undefined);
        }}>Select for workout</button>}
        <small className="muted">Coming next · Muscle map, substitutions, personal records and progression charts</small>
      </div>:<>
        <div className={css.filters}>
          <input type="search" className="input" placeholder="Search exercises, muscles or equipment" aria-label="Search exercises" value={query} onChange={e=>{search(e.target.value);reset();}}/>
          <div>{dropdown("muscle","All muscles",muscles)}{dropdown("equipment","Equipment",gear)}
            <button className="btn btn-small" aria-expanded={more} onClick={()=>showMore(!more)}>Filters{Object.values(filters).filter(Boolean).length?" •":""}</button></div>
          {more && <><div>{dropdown("level","Difficulty",values("level"))}{dropdown("category","Type",values("category"))}{dropdown("source","History",["Favorites","Performed","Custom"])}</div>
            <button className="link-button" onClick={()=>{filter({});search("");reset();}}>Clear filters</button></>}
        </div>
        <div ref={list} className={css.list} onScroll={e=>{const el=e.currentTarget;if(el.scrollHeight-el.scrollTop-el.clientHeight<320 && limit<matches.length)setLimit(n=>n+40);}}>
          <small>{matches.length} exercises · {add?"Select one or more":"Tap for details"}</small>
          {matches.slice(0,limit).map(([id,x],i)=><div key={id}>
            {(!i||section(matches[i-1][0])!==section(id)) && <h3>{section(id)}</h3>}
            <div className={css.row} data-on={selected.has(id)}>
              <button className={css.main} aria-pressed={add?selected.has(id):undefined} onClick={()=>add?choose(x):view(x)}>
                <Photo path={x.images[0]}/><span><strong>{x.name}</strong><small>{x.muscle} · {x.equipment}</small>
                {selected.has(id)&&<small>✓ {selected.get(id)}</small>}</span>
              </button>
              <button disabled={busy} aria-label={"Favorite "+x.name} aria-pressed={!!prefs.get(id)?.favorite} onClick={()=>write(id,{favorite:!prefs.get(id)?.favorite})}>{prefs.get(id)?.favorite?"★":"☆"}</button>
              <button aria-label={"Details for "+x.name} onClick={()=>view(x)}>ⓘ</button>
            </div>
          </div>)}
          {limit<matches.length && <button className="btn" onClick={()=>setLimit(n=>n+40)}>Show more</button>}
          {!matches.length && <button className="btn" onClick={()=>create(true)}>Create custom exercise</button>}
          <p className="small muted">Coming next · Equipment profiles and custom demonstrations</p>
        </div>
        {add && selected.size>0 && <footer><button className="link-button" onClick={()=>select(new Map())}>Clear</button><button className="btn btn-primary" disabled={busy} onClick={confirm}>{starting?"Start with":"Add"} {selected.size} exercise{selected.size===1?"":"s"}</button></footer>}
      </>}
    </div>
  </dialog>,document.body);
}
