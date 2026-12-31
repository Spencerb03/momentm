"use client";
// Profile page: shows who is signed in and lets them sign out.

import {deviceKey,removeDevice} from "@/lib/pushDevices";
import Card from "@/components/Card";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";

export default function AccountCard() {
  const { session } = useAuth();

  async function signOut() {
    try {
      if (session) {
        const id=localStorage.getItem(deviceKey(session.user.id));
        if (id) await removeDevice(session.access_token,session.user.id,id);
      }
    } catch {
      // A connection failure must never trap the user in a signed-in session.
      try {
        const reg=await navigator.serviceWorker?.getRegistration();
        const subscription=await reg?.pushManager.getSubscription();
        await subscription?.unsubscribe();
      } catch { /* The sender also removes expired Apple subscriptions. */ }
    } finally {
      await supabase?.auth.signOut();
    }
  }

  return (
    <Card title="Account">
      <p>
        Signed in as <strong>{session?.user.email}</strong>
      </p>
      <div className="card-actions">
        <button type="button" className="btn" onClick={signOut}>
          Sign out
        </button>
      </div>
    </Card>
  );
}
