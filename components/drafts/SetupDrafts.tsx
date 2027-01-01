"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import type {Entry} from "@/lib/drafts";
import {useDrafts} from "./Drafts";
import ConfirmButton from "../ui/ConfirmButton";
import styles from "./drafts.module.css";

type Kind="habit"|"challenge";
export function useSetupDrafts(kind:Kind){
  const {entries}=useDrafts();
  const rows=entries.filter(e=>e.content?.category===kind);
  // Freeze the opening revision so a remote write can't replace a form in use.
  const [opening,setOpening]=useState<{row?:Entry;editId?:string}|null>(null);
  function open(row?:Entry,editId?:string){
    setOpening({row,editId:editId??(row?.content?.fields.editId as string|undefined)});
  }
  useEffect(()=>{
    const url=new URL(location.href);
    const row=entries.find(e=>e.id===url.searchParams.get("draft") && e.content?.category===kind);
    if(!row || row.conflict || opening) return;
    const timer=setTimeout(()=>{
      url.searchParams.delete("draft");
      history.replaceState(history.state,"",url);
      open(row);
    },0);
    return ()=>clearTimeout(timer);
  },[entries,kind,opening]);
  return {rows,opening,open,close:()=>setOpening(null)};
}

export default function SetupDrafts({kind,rows,open}:{kind:Kind;rows:Entry[];open:(row:Entry)=>void}){
  const {discardTemplate}=useDrafts();
  const [error,setError]=useState("");
  if(!rows.length) return null;
  return <details className="card" open>
    <summary>Unfinished {kind}s ({rows.length})</summary>
    {rows.map(row=>{
      const content=row.content!;
      const f=content.fields;
      const habit=f.habit as {frequency:string;category:string}|undefined;
      return <div className={styles.item} key={row.id}>
        <strong>{content.title}</strong>
        <small>{habit?(f.editId?"Editing":"New")+" · "+habit.frequency+" · "+habit.category:
          String(f.start||"No date")+" · "+(Array.isArray(f.rows)?f.rows.length:0)+" requirements"} · {new Date(content.updated).toLocaleString()}
          {row.base!==row.revision?" · Pending sync":""}</small>
        {row.conflict?<Link href="/drafts">Review conflicting versions</Link>:<div className="row-actions">
          <button className="btn btn-small" onClick={()=>open(row)}>Resume</button>
          <ConfirmButton small danger label="Discard" question="Discard this draft?" onConfirm={()=>{
            setError(discardTemplate(row)?"":"Couldn’t discard. Reopen Drafts and try again.");
          }}/>
        </div>}
      </div>;
    })}
    {error && <small role="alert">{error}</small>}
  </details>;
}
