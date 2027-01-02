"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {createContext,useContext,useEffect,useState,type ReactNode} from "react";
import {useAuth} from "./auth/AuthProvider";
import {useNutrition} from "./NutritionProvider";
import {listWorkouts} from "@/lib/data/workouts";
import {listChallenges} from "@/lib/data/challenges";
import type {Challenge,Workout} from "@/lib/types";
import {todayKey} from "@/lib/dates";

const firsts={walk:"m13_7",run:"m13_8",swim:"m13_9",cycle:"m13_10",strength:"m13_11"};
export const tracked=new Set(["m13_4","m13_6","m13_12",...Object.values(firsts)]);
function useAwardState(){
  const user=useAuth().session?.user.id;
  const {foods,status}=useNutrition();
  const key="momentm.seenAwards."+user;
  const [seen,setSeen]=useState<string[]>([]);
  const [workouts,setWorkouts]=useState<Workout[]>([]);
  const [challenges,setChallenges]=useState<Challenge[]>([]);
  const [message,setMessage]=useState("Loading activity…");
  useEffect(()=>{
    if(!user)return;
    let active=true;
    function refresh(){
      Promise.all([listWorkouts(),listChallenges()]).then(([ws,cs])=>{
        if(!active)return;
        setWorkouts(ws);setChallenges(cs);setMessage("");
        try{setSeen(JSON.parse(localStorage.getItem(key)??"[]"));}catch{}
      }).catch(()=>{if(active)setMessage("Couldn’t load activity. Reopen when online.");});
    }
    refresh();
    window.addEventListener("momentm:activity",refresh);
    window.addEventListener("focus",refresh);
    return ()=>{active=false;window.removeEventListener("momentm:activity",refresh);window.removeEventListener("focus",refresh);};
  },[user,key]);
  const earned:Record<string,string>={};
  const today=todayKey();
  function first(id:string,date:string){
    if(date<=today && (!earned[id] || date<earned[id])) earned[id]=date;
  }
  for(const w of workouts){first("m13_6",w.workout_date);first(firsts[w.activity],w.workout_date);}
  for(const c of challenges)first("m13_4",c.start_date);
  for(const f of foods)first("m13_12",f.log_date);
  const path=usePathname();
  const unread=Object.keys(earned).filter(id=>!seen.includes(id));
  const ids=JSON.stringify(unread);
  useEffect(()=>{
    if(path!=="/achievements" || message || status || ids==="[]")return;
    const next=[...seen,...JSON.parse(ids)];
    try{localStorage.setItem(key,JSON.stringify(next));}catch{}
    const timer=setTimeout(()=>setSeen(next),0);
    return ()=>clearTimeout(timer);
  },[path,ids,seen,key,message,status]);
  return {workouts,challenges,foods,earned,unread,message:message||status,user};
}
const Context=createContext<ReturnType<typeof useAwardState>|null>(null);
export function AwardsProvider({children}:{children:ReactNode}){
  const state=useAwardState();
  return <Context.Provider value={state}>{children}</Context.Provider>;
}
export const useAwards=()=>useContext(Context)!;

export function Trophy({size=23}:{size?:number}){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M6 3h12v5c0 5-3 8-6 8s-6-3-6-8zM6 5H2c0 5 2 7 5 7m11-7h4c0 5-2 7-5 7m-5 4v5m-4 0h8"/>
  </svg>;
}
export function TrophyLink(){
  const {unread,message}=useAwards();
  const count=message?0:unread.length;
  return <Link href="/achievements" aria-label={"Achievements and statistics, "+count+" new awards"} className="trophy-link">
    <Trophy/>{count>0 && <small>{count}</small>}
  </Link>;
}
