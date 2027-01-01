"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { useDrafts } from "@/components/drafts/Drafts";
import { draftId, type Entry } from "@/lib/drafts";

// A form owns its starting revision. Never overwrite an edit received while open.
export function useFormDraft(category:"workout"|"plan"|"habit"|"challenge",title:string,fields:Record<string,unknown>,resume?:Entry,editId?:string,clear=false) {
  const {store,entries}=useDrafts();
  const [id]=useState(()=>resume?.id??draftId(category,editId));
  const row=entries.find(e=>e.id===id);
  const [recordId]=useState(()=>String(resume?.content?.fields.recordId??editId??crypto.randomUUID()));
  const revision=useRef(resume?.revision??null);
  const data=JSON.stringify(fields);
  const first=useRef(data);
  const last=useRef(data);
  const timer=JSON.stringify((fields.log as {timer?:unknown}|undefined)?.timer);
  const priorTimer=useRef(timer);
  const done=useRef(false);
  const [error,setError]=useState("");
  const [known,setKnown]=useState(resume?.revision??null);
  const blocked=!!row?.conflict || (row?.content?row.revision:null)!==known;
  useLayoutEffect(()=>{
    if (!store || done.current || last.current===data || blocked) return;
    const content=clear || (!resume && data===first.current)?null:{
      category,title,fields:{...JSON.parse(data),recordId,editId},updated:new Date().toISOString()
    };
    if(!content && !revision.current) {last.current=data;return;}
    const ok=store.save(id,content,revision.current);
    if (ok) {
      revision.current=content?store.entries.get(id)!.revision:null;
      last.current=data;
      if (timer!==priorTimer.current) {
        priorTimer.current=timer;
        void store.sync();
      }
    }
    // Keep status aligned with the acknowledged local write before another edit.
    setError(ok?"":"Could not save this draft. Keep this form open.");
    setKnown(revision.current);
  },[store,id,data,recordId,title,category,editId,resume,blocked,clear,timer]);
  const warning=blocked?"This draft changed elsewhere. Reopen it from Drafts before continuing.":error;
  async function finish(action:()=>Promise<void>) {
    if (!store || warning) throw Error(warning||"Draft storage is loading.");
    const latest=store.entries.get(id);
    if (latest?.conflict || (latest?.content?latest.revision:null)!==revision.current)
      throw Error("Draft changed. Review it before continuing.");
    await action();
    done.current=true;
    if (revision.current && store.save(id,null,revision.current)) void store.sync();
  }
  async function discard() {
    if (!store || !revision.current || !store.save(id,null,revision.current))
      throw Error("Could not delete this draft. Review it in Drafts.");
    done.current=true;
    void store.sync();
  }
  return {recordId,finish,discard,warning,disabled:!!warning||!store,
    status:warning || (row?.content?(row.base===row.revision?"Draft saved":"Saved on device"):"")};
}
