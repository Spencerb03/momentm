"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {createContext,useContext,useEffect,useState,type ReactNode} from "react";
import {useAuth} from "./auth/AuthProvider";
import {useNutrition} from "./NutritionProvider";
import {listWorkouts} from "@/lib/data/workouts";
import {listChallenges} from "@/lib/data/challenges";
import type {Challenge,Workout} from "@/lib/types";
import {loadAwards,type AwardSnapshot} from "@/lib/data/awards";

export const tracked=new Set([
  ...Array.from({length:5},(_,i)=>["bronze","silver","gold","platinum"].map(t=>"m17_"+(i+1)+"_"+t)).flat(),
  "m21_2","m21_5",
  ...Array.from({length:15},(_,i)=>["bronze","silver","gold","platinum"].map(t=>(i<13?"m16_"+(i+1):"m15_"+(i-5))+"_"+t)).flat(),
  "m13_1","m13_2","m13_14","m13_18","m13_19","m13_20",
  "m13_4","m13_6","m13_7","m13_8","m13_9","m13_10","m13_11","m13_12","m15_month","m21_3","m21_6",
  ...["m14_","m15_"].flatMap(prefix=>Array.from({length:7},(_,i)=>["bronze","silver","gold","platinum"].map(t=>prefix+(i+1)+"_"+t)).flat())
]);

function useAwardState(){
  const user=useAuth().session?.user.id;
  const {foods,goals,status}=useNutrition();
  const viewing=usePathname()==="/achievements";
  const [snapshot,setSnapshot]=useState<AwardSnapshot>();
  const [summary,setSummary]=useState(false);
  const [workouts,setWorkouts]=useState<Workout[]>([]);
  const [challenges,setChallenges]=useState<Challenge[]>([]);
  const [message,setMessage]=useState("Loading activity…");
  useEffect(()=>{
    if(!user || status)return;
    let active=true,version=0;
    async function refresh(){
      const seq=++version;
      try{
        const [result,ws,cs]=await Promise.all([loadAwards(viewing),viewing?listWorkouts():null,viewing?listChallenges():null]);
        if(!active || seq!==version)return;
        setSnapshot(result);
        if(ws)setWorkouts(ws);
        if(cs)setChallenges(cs);
        if(viewing && result.summary)setSummary(true);
        if(!viewing)setSummary(false);
        setMessage("");
      }catch(e){if(active && seq===version)setMessage((e as Error).message);}
    }
    let timer=window.setTimeout(refresh,100);
    function queueRefresh(){clearTimeout(timer);timer=window.setTimeout(refresh,180);}
    let midnight:number;
    function schedule(){
      const next=new Date();next.setHours(24,0,1,0);
      midnight=window.setTimeout(()=>{void refresh();schedule();},next.getTime()-Date.now());
    }
    schedule();
    const events=["momentm:awards","momentm:activity","focus","online"];
    events.forEach(event=>window.addEventListener(event,queueRefresh));
    return ()=>{active=false;clearTimeout(timer);clearTimeout(midnight);events.forEach(event=>window.removeEventListener(event,queueRefresh));};
  },[user,foods,goals,status,viewing]);
  const earned:Record<string,string>={};
  const history:Record<string,string[]>={};
  const unread:string[]=[];
  for(const row of snapshot?.history??[]){
    earned[row.id]??=row.date;
    (history[row.id]??=[]).push(row.date);
    if(!row.seen)unread.push(row.id);
  }
  return {workouts,challenges,foods,earned,unread,history,summary,dismiss:()=>setSummary(false),
    metrics:snapshot?.metrics,message:message||status,user};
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
