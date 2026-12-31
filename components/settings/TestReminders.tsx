import {useState} from "react";
import {categories} from "@/lib/notifications";
import {inbox} from "@/lib/data/inbox";

export function TestReminders(){
 const [category,choose]=useState<string>("morning");
 const [status,set]=useState("");
 return <details><summary>Quick notification tests</summary><div className="stack-tight">
 <small>Send one sample to registered devices in about a minute. Tests ignore schedules and daily limits.</small>
 <select className="input" aria-label="Sample category" value={category} onChange={e=>{choose(e.target.value);set("")}}>{categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select>
 <button type="button" disabled={status==="Scheduling…"} className="btn" onClick={async()=>{set("Scheduling…");try{await inbox("test",category);set("Scheduled. Close MOMENTM to test delivery.")}catch{set("Check device registration and wait a minute between tests.")}}}>Send sample</button>
 <small role="status">{status}</small></div></details>
}
