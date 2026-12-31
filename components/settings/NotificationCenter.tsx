"use client";

import {useRef,useState} from "react";
import {usePrefs} from "@/lib/prefsStore";
import {categories,cleanAlerts,previewText} from "@/lib/notifications";
import {useProfile} from "@/components/ProfileProvider";
import css from "./notifications.module.css";

export default function NotificationCenter() {
  const dialog=useRef<HTMLDialogElement>(null);
  const [sample,setSample]=useState(false);
  const [read,setRead]=useState(false);
  const prefs=usePrefs();
  const {profile}=useProfile();
  return <>
    <button className={css.bell} aria-label="Notification center" onClick={()=>{
      setSample(false);setRead(false);dialog.current?.showModal();
    }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5 10a7 7 0 0 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7M10 20a2.4 2.4 0 0 0 4 0"/>
      </svg>
    </button>
    <dialog ref={dialog} className="sync-sheet" aria-label="Notification center">
      <div className={css.bellBody}>
        <header><h2>Notifications</h2><button className="link-button" onClick={()=>dialog.current?.close()}>Close</button></header>
        <small>Last 30 days · Preview</small>
        <p>Reminder history is coming soon. Device tests won’t appear here.</p>
        {sample ? <div className={css.preview}>
          <div><span className={css.icon}/> Sample workout <small>{read?"Read":"Unread"}</small></div>
          <p>{previewText(categories[0],cleanAlerts(prefs.notifications),profile.display_name)}</p>
          <button className="link-button" onClick={()=>setRead(!read)}>Mark as {read?"unread":"read"}</button>
        </div> : <button className="btn" onClick={()=>setSample(true)}>Preview a reminder</button>}
      </div>
    </dialog>
  </>;
}
