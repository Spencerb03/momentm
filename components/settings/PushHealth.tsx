"use client";

import {createContext,useCallback,useContext,useEffect,useRef,useState} from "react";
import Link from "next/link";
import {useAuth} from "../auth/AuthProvider";
import {deviceKey,devices,sameKey} from "@/lib/pushDevices";
import {handlesPush} from "@/lib/pushWorker";

type Health={level:"idle"|"ok"|"attention"|"offline";text:string;checked?:number;permission?:string;registered?:boolean};
const initial:Health={level:"idle",text:"Checking registration…"};
const Context=createContext({health:initial,busy:false,check:async(force=false)=>{void force;}});
export const usePushHealth=()=>useContext(Context);

export function PushHealthProvider({children}:{children:React.ReactNode}){
  const {session}=useAuth();
  const user=session!.user.id;
  const token=session!.access_token;
  const [health,setHealth]=useState(initial);
  const [busy,setBusy]=useState(false);
  const running=useRef(false);
  const check=useCallback(async(force=false)=>{
    if(running.current || document.hidden) return;
    running.current=true;
    setBusy(true);
    const key=deviceKey(user);
    const stamp=key+".checked";
    const permission=typeof Notification==="undefined"?"unsupported":Notification.permission;
    let checked=0;
    let registered=false;
    function report(level:Health["level"],text:string){
      setHealth({level,text,permission,checked,registered});
    }
    try{
      const id=localStorage.getItem(key);
      checked=Number(localStorage.getItem(stamp));
      if(!id) return report("idle","Not registered on this device");
      if(permission!=="granted") return report("attention","Allow notifications for MOMENTM on this iPhone.");
      if(!navigator.onLine) return report("offline","Offline · will check on reconnect");
      const list=await devices(token,"list");
      if(localStorage.getItem(key)!==id) return;
      registered=list.devices.some(d=>d.id===id);
      if(!registered && !force) return report("attention","This device is no longer registered.");
      const reg=await navigator.serviceWorker?.getRegistration();
      if(!reg?.active || !reg.pushManager || !await handlesPush(reg.active))
        return report("attention","Close all MOMENTM windows and reopen from your Home Screen.");
      const bytes=Uint8Array.from(atob(list.publicKey.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
      const manager=reg.pushManager;
      let sub=await manager.getSubscription();
      if(localStorage.getItem(key)!==id) return;
      if(sub && !force && !sameKey(sub,bytes)) return report("attention","Your subscription needs a refresh.");
      if(force && sub){
        await sub.unsubscribe();
        sub=await manager.getSubscription();
        if(sub) return report("attention","Reopen MOMENTM and retry repair.");
      }
      const missing=!sub;
      sub??=await manager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
      if(localStorage.getItem(key)!==id) return;
      // The server binds the endpoint to the authenticated account and refreshes its keys.
      const next=await devices(token,"register",{publicKey:list.publicKey,subscription:sub});
      if(!next.registered) throw Error("Registration failed.");
      if(localStorage.getItem(key)!==id) return;
      localStorage.setItem(key,next.registered);
      if(registered && id!==next.registered) await devices(token,"remove",{id});
      registered=true;
      checked=Date.now();
      localStorage.setItem(stamp,String(checked));
      report("ok",force || missing || id!==next.registered?"Registration repaired":"Registration connected");
    }catch(err){
      report(navigator.onLine?"attention":"offline",err instanceof TypeError?"Couldn’t reach the notification service. Try again.":"Check notification permission and try Repair notifications.");
    }finally{
      running.current=false;
      setBusy(false);
    }
  },[token,user]);
  useEffect(()=>{
    const refresh=()=>{void check();};
    const events=["online","pageshow","momentm:devices"];
    events.forEach(e=>window.addEventListener(e,refresh));
    document.addEventListener("visibilitychange",refresh);
    const timer=setTimeout(refresh,0);
    return ()=>{
      clearTimeout(timer);
      events.forEach(e=>window.removeEventListener(e,refresh));
      document.removeEventListener("visibilitychange",refresh);
    };
  },[check]);
  return <Context.Provider value={{health,busy,check}}>{children}</Context.Provider>;
}

export function PushWarning(){
  const {health}=usePushHealth();
  const [dismissed,setDismissed]=useState("");
  if(health.level!=="attention" || dismissed===health.text) return null;
  return <aside className="card card-actions">
    <Link className="link-button small" href="/settings#notifications">Notifications need attention · Check settings</Link>
    <button className="link-button small push-right" onClick={()=>setDismissed(health.text)}>Dismiss</button>
  </aside>;
}

export function HealthDetails({compact=false}:{compact?:boolean}){
  const {health:h,busy,check}=usePushHealth();
  return <details className="stack-tight" open={!compact && h.level==="attention"?true:undefined}>
    <summary style={{cursor:"pointer",paddingBlock:10}}>
      <span aria-hidden style={{color:h.level==="ok"?"var(--color-success)":h.level==="attention"?"#d68b26":"var(--color-text-muted)"}}>● </span>
      {busy?"Checking registration…":h.text}
    </summary>
    <small>Permission · {h.permission??"Checking"}<br/>
      Registration · {h.registered?"On file":h.level==="offline"?"Offline":"Unverified"}<br/>
      Last successful check · {h.checked?new Date(h.checked).toLocaleString():"None on this device"}</small>
    {!compact && <>
      <p className="small">1. Try Local test below. If it’s silent, check iPhone notification settings and Focus.</p>
      <p className="small">2. Send a 30-second push and close MOMENTM. Apple acceptance doesn’t confirm display.</p>
      <p className="small">3. If only the push fails, repair this device, then repeat the test. Your reminder schedule stays the same.</p>
      <div className="card-actions">
        <button className="btn btn-small" disabled={busy} onClick={()=>void check()}>Check now</button>
        {h.permission==="granted" && h.level!=="idle" && <button className="btn btn-primary" disabled={busy || h.level==="offline"} onClick={()=>void check(true)}>Repair notifications</button>}
      </div>
    </>}
  </details>;
}
