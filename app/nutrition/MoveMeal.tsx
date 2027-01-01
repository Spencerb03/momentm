"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {useDrafts} from "@/components/drafts/Drafts";
import {todayKey} from "@/lib/dates";
import {mealKey,mealUrl,type MealDraft} from "./mealDraft";
import type {Row} from "@/lib/drafts";

export default function MoveMeal({row,close}:{row:Row;close?:()=>void}){
  const {store,status}=useDrafts();
  const router=useRouter();
  const [error,setError]=useState("");
  if(!row.content) return null;
  const data=row.content.fields as MealDraft;
  const today=todayKey();
  if(data.date>=today) return null;
  function move(){
    if(!store || !row.content || store.entries.get(row.id)?.revision!==row.revision || store.entries.get(row.id)?.conflict) {
      setError("Review this meal in Drafts before moving it.");return;
    }
    const key=mealKey(today,data.meal);
    const fields={...data,date:today,items:data.items.map(item=>({...item,log_date:today}))};
    if(!store.save(key,{...row.content,updated:new Date().toISOString(),fields},null)){
      setError("Check today’s draft first. Nothing was moved.");return;
    }
    if(!store.save(row.id,null,row.revision)){
      setError("Copied to today. Review both drafts before logging.");return;
    }
    void store.sync();
    close?.();
    router.push(mealUrl(today,data.meal));
  }
  return <span><button type="button" className="link-button small" disabled={status!=="Account connected"} onClick={move}>Move to today</button>
    {error && <small role="alert">{error}</small>}</span>;
}
