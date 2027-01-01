"use client";
import {HealthDetails} from "./PushHealth";

import { useEffect, useState } from "react";
import PushTest from "./PushTest";
import Card from "@/components/Card";

function permission() {
  if (!("Notification" in window) || !("serviceWorker" in navigator) ||
      typeof Notification.requestPermission !== "function") return "unsupported";
  return Notification.permission;
}

export default function DeviceSettings({pushTest}: {pushTest:boolean}) {
  const [state, setState] = useState(permission);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    function refresh() { setState(permission()); }
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  async function test() {
    setBusy(true);
    setMessage("");
    try {
      const result = permission() === "default" ? await Notification.requestPermission() : permission();
      setState(result);
      if (result !== "granted") return;
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration?.active) {
        setMessage("The app is still getting ready. Reopen it online and try again.");
        return;
      }
      await registration.showNotification("MOMENTM", {
        body: "You’re all set for this device test. Have a great day!",
        tag: "momentm-device-test",
        icon: "/pwa/icon-192.png?v=b3",
      });
      setMessage("Test requested. Check Notification Center if Focus silences the banner.");
    } catch {
      setState(permission());
      setMessage("This device couldn’t display a local test. Check notification permissions. Some browsers require a push from a server.");
    } finally {
      setBusy(false);
    }
  }

  return <Card title="Notifications on this device">
    <div className="stack">
      {pushTest && <HealthDetails/>}
      {pushTest && <PushTest allowed={state === "granted"} />}
      <h3>Local test</h3>
      <p>Show one alert immediately on this device. No scheduled reminders will be enabled.</p>
      {state === "unsupported" ? <p>On iPhone, open MOMENTM from your Home Screen on iOS 16.4 or later.</p>
        : state === "denied" ? <p>Notifications are blocked. On iPhone, open Settings → Notifications and allow alerts for this app.</p>
        : <button className="btn btn-primary" disabled={busy} onClick={test}>
          {busy ? "Checking…" : state === "granted" ? "Send test notification" : "Allow notifications and test"}
        </button>}
      {message && <p role="status">{message}</p>}
    </div>
  </Card>;
}
