"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import ConfirmButton from "./ui/ConfirmButton";
import { useAuth } from "./auth/AuthProvider";
import { forget, pending, type Checkin } from "@/lib/checkins";
import { syncCheckin } from "@/lib/data/checkins";

export default function AppStatus() {
  const user = useAuth().session!.user.id;
  const path = usePathname();
  const [offline,setOffline] = useState(false);
  const [items,setItems] = useState<Checkin[]>([]);
  const [message,setMessage] = useState("");
  const [update,setUpdate] = useState(false);
  const sheet = useRef<HTMLDialogElement>(null);

  useEffect(()=>{
    const root = document.documentElement;
    const viewport = window.visualViewport;
    function resize() {
      const editing = document.activeElement?.matches("input, textarea, [contenteditable=true]");
      const keyboard = !!editing && !!viewport && viewport.scale === 1 && innerHeight-viewport.height > 120;
      root.toggleAttribute("data-keyboard",keyboard);
      // Let iOS reveal the caret. Scrolling here fights manual scrolling during keyboard resize.
    }
    function blur() { root.removeAttribute("data-keyboard"); }
    document.addEventListener("focusin",resize);
    viewport?.addEventListener("resize",resize);
    document.addEventListener("focusout",blur);
    return ()=>{
      document.removeEventListener("focusin",resize);
      viewport?.removeEventListener("resize",resize);
      document.removeEventListener("focusout",blur);
      root.removeAttribute("data-keyboard");
    };
  },[]);

  useEffect(()=>{
    const theme = document.querySelector('meta[name="theme-color"]');
    const header = document.querySelector(".app-header");
    function tint() {
      if(header) theme?.setAttribute("content",getComputedStyle(header).backgroundColor);
    }
    tint();
    const observer=new MutationObserver(tint);
    observer.observe(document.documentElement,{attributes:true});
    observer.observe(document.head,{childList:true,subtree:true});
    return ()=>observer.disconnect();
  },[path]);

  useEffect(()=>{
    let active=true, syncing=false, lastCheck=0;
    const worker = process.env.NODE_ENV === "production" && "serviceWorker" in navigator
      ? navigator.serviceWorker.register("/sw.js",{scope:"/",updateViaCache:"none"}).catch(()=>null)
      : null;
    async function checkBuild() {
      if(!worker || Date.now()-lastCheck<60000) return;
      lastCheck=Date.now();
      try {
        const res=await fetch("/sw.js",{method:"HEAD",cache:"no-store"});
        const version=res.headers.get("X-Momentm-Build");
        if(active && res.ok && version) setUpdate(version!==process.env.NEXT_PUBLIC_APP_BUILD);
        await (await worker)?.update();
      } catch { /* Retry after returning to the app. */ }
    }
    async function refresh() {
      if(!active || document.hidden) return;
      setOffline(!navigator.onLine);
      if(navigator.onLine) void checkBuild();
      if(syncing) return;
      syncing=true;
      try {
        const list=pending(user);
        setItems(list);
        if(!navigator.onLine || !list.length) return;
        setMessage("Syncing…");
        let conflict=false, failed=false;
        for(const item of list) {
          if(!active) return;
          try {
            if(await syncCheckin(item)) forget(item);
            else conflict=true;
          } catch {
            failed=true;
          }
        }
        setMessage(failed?"Some totals couldn’t sync. Check your connection and retry.":conflict?"Another edit was found. Your saved data is unchanged. Review the pending total before discarding it.":"");
      } catch {
        setMessage("Couldn’t sync. Check your connection and device storage, then retry.");
      } finally {
        syncing=false;
        if(active) {
          try { setItems(pending(user)); } catch { /* Storage unavailable */ }
        }
      }
    }
    const open=()=>sheet.current?.showModal();
    const events=["online","offline","pageshow","storage","momentm:queue"];
    events.forEach(name=>window.addEventListener(name,refresh));
    document.addEventListener("visibilitychange",refresh);
    window.addEventListener("momentm:offline",open);
    const timer=setInterval(refresh,300000);
    void refresh();
    return ()=>{
      active=false;
      clearInterval(timer);
      events.forEach(name=>window.removeEventListener(name,refresh));
      document.removeEventListener("visibilitychange",refresh);
      window.removeEventListener("momentm:offline",open);
    };
  },[user]);

  const label=offline?"Offline":items.length?"Pending":update?"Update":"";
  return <>
    {label && <button className="app-status" onClick={()=>sheet.current?.showModal()}>
      {label}{items.length ? " · "+items.length : ""}
    </button>}
    <dialog className="sync-sheet" ref={sheet} aria-label="App status">
      <div className="stack">
        <h2>{offline?"Offline":items.length?"Pending check-ins":update?"Update available":"Up to date"}</h2>
        {offline && <p>Keep this screen open. On a loaded Today page, you can save one total per daily habit, including water. Other changes need a connection.</p>}
        {!!items.length && <>
          <p>Saved on this device. Sync resumes when you’re online with MOMENTM open.</p>
          <ul>{items.map(item=><li key={item.habit+item.date}>
            {item.name} · {item.date} · {item.value}
            {!offline && message!=="Syncing…" && <ConfirmButton
              small danger label="Discard local total" confirmLabel="Discard"
              question="Discard this pending total and keep the server version?"
              onConfirm={()=>{
                forget(item);
                setItems(pending(user));
              }}
            />}
          </li>)}</ul>
          {!offline && <><p role="status">{message}</p><button className="btn" onClick={()=>window.dispatchEvent(new Event("momentm:queue"))}>Retry sync</button></>}
        </>}
        {update && !offline && !items.length && <>
          <p>Finish any workout and save your entries before reloading. You can keep working until you’re ready.</p>
          <ConfirmButton label="Reload MOMENTM" confirmLabel="Reload"
            question="Reload now? Unsaved changes will be lost."
            onConfirm={()=>location.reload()} />
        </>}
        <button className="btn" onClick={()=>sheet.current?.close()}>Close</button>
      </div>
    </dialog>
  </>;
}
