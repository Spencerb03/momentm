"use client";
import {useEffect,useState,useRef,useCallback} from "react";
import {categories,snoozes} from "@/lib/notifications";
import {usePrefs} from "@/lib/prefsStore";
import {inbox,type Notice} from "@/lib/data/inbox";
import ConfirmButton from "../ui/ConfirmButton";
import css from "./notifications.module.css";

export default function NotificationCenter(){
 const dialog=useRef<HTMLDialogElement>(null);
 const [items,set]=useState<Notice[]>([]);
 const [status,report]=useState("");
 const [filter,choose]=useState("");
 const [delay,change]=useState(usePrefs().notifications?.snooze??15);
 const queue=useRef(Promise.resolve());
 const sync=useCallback(async(cmd="list",key="",minutes=0)=>{
 const run=queue.current.then(async()=>{
 try{
 const {entries,badge}=await inbox(cmd,key,minutes);
 if(["read_one","unread","delete_one"].includes(cmd)){
   const row=entries.find(entry=>entry.id===key);
   if(cmd==="delete_one"?!!row:row && row.seen!==(cmd==="read_one")){
     report("This inbox needs the individual notification update.");return;
   }
 }
 set(entries);report(cmd==="snooze"?"Snoozed for "+minutes+" minutes.":"");
 if(navigator.setAppBadge)void (badge?navigator.setAppBadge(badge):navigator.clearAppBadge()).catch(()=>{});
 }catch{report("Couldn’t update notifications. Check your connection and try again.");}
 });
 queue.current=run;
 return run;
 },[]);
 useEffect(()=>{
 const q=new URLSearchParams(location.search), id=q.get("notice");
 const refresh=()=>{if(!document.hidden)void sync()};
 const timer=window.setTimeout(()=>{if(id&&/^[0-9a-f-]{36}$/.test(id)){if(q.has("inbox")){void sync();dialog.current?.showModal();}
 else void sync("read_one",id);
 q.delete("notice");q.delete("inbox");
 window.history.replaceState(window.history.state,"",location.pathname+(q.size?"?"+q:"")+location.hash);}
 else refresh();},0);
 document.addEventListener("visibilitychange",refresh);
 const onPush=(event:MessageEvent)=>{if(event.data==="momentm:notice")refresh()};navigator.serviceWorker?.addEventListener("message",onPush);
 return ()=>{window.clearTimeout(timer);document.removeEventListener("visibilitychange",refresh);navigator.serviceWorker?.removeEventListener("message",onPush)};
 },[sync]);
 const shown=items.filter(i=>!filter||i.category===filter);
 const unread=items.filter(i=>!i.seen).length;
 return <>
 <button className={css.bell} aria-label="Notification center" style={{position:"relative"}} onClick={()=>{void sync();dialog.current?.showModal()}}>
 <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 10a7 7 0 0 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7M10 20a2.4 2.4 0 0 0 4 0"/></svg>
 {!!unread&&<small style={{position:"absolute",right:0,top:0,borderRadius:15,padding:"1px 5px",background:"var(--color-accent-fill)",color:"var(--color-on-accent)"}}>{unread}</small>}
 </button>
 <dialog ref={dialog} className="sync-sheet" aria-label="Notification center"><div className={css.bellBody}>
 <header><h2>Notifications</h2><button className="link-button" onClick={()=>dialog.current?.close()}>Close</button></header>
 <small>Last 30 days · {unread} unread</small>
 <select className="input" aria-label="Filter notifications" value={filter} onChange={e=>choose(e.target.value)}><option value="">All categories</option><option value="drafts">Draft reminders</option>{categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select>
 {!!items.length&&<div className="row-actions"><button className="link-button" onClick={()=>sync("all")}>Mark all read</button><ConfirmButton small label="Clear all" question="Clear all notification history?" onConfirm={()=>sync("clear")}/></div>}
 {status&&<p role="status">{status}</p>}
 {!shown.length&&!status&&<p>No notifications here yet.</p>}
 {shown.map(i=><article key={i.id} className="stack-tight" style={{borderTop:"1px solid var(--color-border)",paddingTop:12,overflowWrap:"anywhere"}}>
 <small>{!i.seen?"● Unread · ":""}{new Date(i.sent).toLocaleString()}</small>
 <strong>{i.title}</strong><span>{i.body}</span>
 {i.detail&&<p style={{whiteSpace:"pre-line"}}>{i.detail}</p>}
 <div className="row-actions">
 <button className="btn btn-small" onClick={async()=>{await sync("read_one",i.id);dialog.current?.close();if(/^\/(today|nutrition|challenge|progress|workouts|profile|drafts)(\?|$)/.test(i.path))window.location.assign(i.category==="milestones"&&i.title==="Test · Milestones"?"/progress":i.path)}}>Open</button>
 <button className="link-button small" onClick={()=>sync(i.seen?"unread":"read_one",i.id)}>{i.seen?"Mark unread":"Mark read"}</button>
 <button className="link-button small" onClick={()=>sync("delete_one",i.id)}>Delete</button></div>
 {i.actionable&&<div className="row-actions"><select aria-label="Snooze duration" className="input" style={{maxWidth:115}} value={delay} onChange={e=>change(Number(e.target.value))}>{snoozes.map(n=><option key={n} value={n}>{n} min</option>)}</select>
 <button className="btn btn-small" onClick={()=>sync("snooze",i.id,delay)}>Snooze</button></div>}
 </article>)}
 </div></dialog></>
}
