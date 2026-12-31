"use client";

import { useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";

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

export default function PushTest() {
  const {session} = useAuth();
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [queued,setQueued] = useState(false);

  const [ready,setReady] = useState<{
    manager:PushManager; publicKey:string; key:Uint8Array<ArrayBuffer>;
  } | null>(null);

  async function post(body:object) {
    const response = await fetch("/api/push-test", {
      method:"POST", headers:{"Content-Type":"application/json",Authorization:"Bearer "+session?.access_token},
      body:JSON.stringify(body),
    });
    if (!response.ok) {
      const errors:Record<number,string> = {
        400:"Use the installed iPhone preview for this test.",
        401:"Sign in again to run the test.",
        409:"The preview changed. Reopen the app and try again.",
        429:"Wait one minute before sending another test.",
      };
      setMessage(errors[response.status] ?? "The preview server couldn’t start the test. Reopen the app and retry.");
      return null;
    }
    return response.json();
  }

  async function prepare() {
    setBusy(true);
    setQueued(false);
    setMessage("Checking this device…");
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration?.active || !await handlesPush(registration.active)) {
        setMessage("Close all MOMENTM Preview windows, reopen the Home Screen app and try again to activate the new version.");
        return;
      }
      const setup = await post({action:"prepare"});
      if (!setup?.publicKey) return;
      const publicKey:string = setup.publicKey;
      const key = Uint8Array.from(atob(publicKey.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
      const manager = registration.pushManager;
      const subscription = await manager.getSubscription();
      if (subscription) {
        const old = new Uint8Array(subscription.options.applicationServerKey ?? new ArrayBuffer(0));
        if (old.length !== key.length || old.some((b,i)=>b!==key[i])) {
          await subscription.unsubscribe();
          if (await manager.getSubscription()) throw Error("Subscription still active");
        }
      }
      setReady({manager,publicKey,key});
      setMessage("Ready. Tap below and wait for confirmation before closing the app.");
    } catch {
      setMessage("Couldn’t prepare this device. Open MOMENTM Preview from your iPhone Home Screen and retry.");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!ready) return;
    setBusy(true);
    setMessage("Requesting your test…");
    const {manager,key,publicKey} = ready;
    try {
      const subscription = await manager.subscribe({userVisibleOnly:true,applicationServerKey:key});
      const response = await post({action:"test",subscription,publicKey});
      if (response?.accepted) {
        setQueued(true);
        setMessage("Test scheduled. Swipe MOMENTM Preview away now. Look for a notification in about 30 seconds.");
      }
    } catch {
      setMessage("Couldn’t confirm the test. Check your connection and notification permissions, then retry in a minute.");
    } finally {
      setReady(null);
      setBusy(false);
    }
  }

  return <div className="stack">
    <h3>Closed-app test</h3>
    <p>Request one alert from the preview server. Keep this screen open until the test is scheduled.</p>
    <button className="btn btn-primary" disabled={busy} onClick={ready ? send : prepare}>
      {busy ? "Please wait…" : ready ? "Send push in 30 seconds" : queued ? "Prepare another test" : "Prepare iPhone test"}
    </button>
    {message && <p role="status">{message}</p>}
  </div>;
}
