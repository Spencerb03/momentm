"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/components/auth/AuthProvider";

import { devices, deviceKey, removeDevice, sameKey, type DeviceList } from "@/lib/pushDevices";
import ConfirmButton from "../ui/ConfirmButton";

function handlesPush(worker: ServiceWorker) {
  return new Promise<boolean>(resolve => {
    const channel = new MessageChannel();
    function finish(ok:boolean) {
      clearTimeout(timer);
      channel.port1.close();
      resolve(ok);
    }
    const timer = setTimeout(()=>finish(false),3000);
    channel.port1.onmessage = event=>finish(event.data === "ready");
    worker.postMessage("momentm:push-ready",[channel.port2]);
  });
}

const labels = {
  queued:"Scheduled", sending:"Sending", accepted:"Accepted by Apple",
  failed:"Delivery failed", expired:"Test expired",
};

export default function PushTest({allowed}:{allowed:boolean}) {
  const {session} = useAuth();
  const token=session!.access_token;
  const user=session!.user.id;
  const [data,setData]=useState<DeviceList>();
  const [current,setCurrent]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [ready,setReady]=useState<{manager:PushManager;key:Uint8Array<ArrayBuffer>}>();
  const [revision,setRevision]=useState(0);
  const pending = data?.devices.some(d=>d.status==="queued" || d.status==="sending");

  useEffect(()=>{
    if (busy) return;
    let active=true;
    let sequence=0;
    async function refresh() {
      if(document.hidden) return;
      const request=++sequence;
      try {
        const list=await devices(token,"list");
        const id=localStorage.getItem(deviceKey(user));
        const reg=await navigator.serviceWorker?.getRegistration();
        const sub=allowed && reg?.pushManager ? await reg.pushManager.getSubscription() : null;
        if(!active || request!==sequence) return;
        setData(list);
        if (!list.devices.some(d=>d.status==="queued" || d.status==="sending"))
          setMessage(old=>old.startsWith("Test scheduled.") ? "" : old);
        setCurrent(id && sub && list.devices.some(d=>d.id===id) ? id : "");
      } catch {
        if(active) setMessage("Couldn’t refresh devices. Check your connection and retry.");
      }
    }
    void refresh();
    const timer=pending ? setInterval(refresh,10000) : undefined;
    document.addEventListener("visibilitychange",refresh);
    return ()=>{
      active=false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange",refresh);
    };
  },[token,user,busy,allowed,pending,revision]);

  async function act(task:()=>Promise<void>) {
    setBusy(true);
    setMessage("");
    try { await task(); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Unable to update notifications."); }
    finally { setBusy(false); }
  }

  async function prepare() {
    const reg=await navigator.serviceWorker.getRegistration();
    if (!reg?.active || !reg.pushManager || !await handlesPush(reg.active)) {
      throw Error("Close all preview windows and reopen MOMENTM from your iPhone Home Screen.");
    }
    const publicKey=data!.publicKey;
    const key=Uint8Array.from(atob(publicKey.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
    const manager=reg.pushManager;
    const old=await manager.getSubscription();
    if(old && (!sameKey(old,key) || !localStorage.getItem(deviceKey(user)))) {
      await old.unsubscribe();
      if(await manager.getSubscription()) throw Error("Reopen the preview and try again.");
    }
    setReady({manager,key});
    setMessage("Ready. Register this iPhone once to keep it connected across app updates.");
  }

  async function register() {
    const subscription=await ready!.manager.subscribe({userVisibleOnly:true,applicationServerKey:ready!.key});
    const result=await devices(token,"register",{subscription,publicKey:data!.publicKey});
    if(!result.registered) throw Error("Registration failed. Try again.");
    localStorage.setItem(deviceKey(user),result.registered);
    setCurrent(result.registered);
    setReady(undefined);
    setData(result);
    setMessage("Registered. No recurring reminders are enabled.");
  }

  async function test() {
    const result=await devices(token,"test",{id:current,occurrence:crypto.randomUUID()});
    setData(result);
    setMessage("Test scheduled. Close MOMENTM now. Allow 30–45 seconds for delivery.");
  }

  return <div className="stack">
    <h3>Background notifications</h3>
    <p>Register this iPhone to receive alerts while MOMENTM is closed. Removing a device cancels its queued tests.</p>
    {allowed && data?.publicKey && <button className="btn btn-primary" disabled={busy || !!data.devices.find(d=>d.id===current && (d.status==="queued" || d.status==="sending"))}
      onClick={()=>act(current ? test : ready ? register : prepare)}>
      {busy ? "Please wait…" : current ? "Send push in 30 seconds" : ready ? "Register this iPhone" : "Prepare iPhone"}
    </button>}
    {message && <p role="status">{message}</p>}
    <h3>Registered devices</h3>
    {!data ? <p>Checking devices…</p> : !data.devices.length && <p>No devices registered.</p>}
    {data?.devices.map(d=><div key={d.id} className="stack-tight">
      <strong>{d.id===current ? "This iPhone" : d.label} · {d.id.slice(0,6)}</strong>
      <p className="muted small">Added {new Date(d.enrolled).toLocaleString()}</p>
      {d.status && <p>Last test · {labels[d.status]}</p>}
      <ConfirmButton small disabled={busy} label="Remove device" question="Stop notifications for this device?" confirmLabel="Remove"
        onConfirm={()=>act(async()=>{
          setData(await removeDevice(token,user,d.id));
          if(d.id===current) {setCurrent("");setReady(undefined);}
          setMessage("Device removed.");
        })}/>
    </div>)}
    <button className="link-button" disabled={busy} onClick={()=>{setMessage("");setRevision(n=>n+1);}}>Refresh devices</button>
  </div>;
}
