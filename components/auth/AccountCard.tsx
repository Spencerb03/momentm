"use client";
// Profile page: shows who is signed in and lets them sign out.

import Card from "@/components/Card";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";

export default function AccountCard() {
  const { session } = useAuth();

  return (
    <Card title="Account">
      <p>
        Signed in as <strong>{session?.user.email}</strong>
      </p>
      <div className="card-actions">
        <button type="button" className="btn" onClick={() => supabase?.auth.signOut()}>
          Sign out
        </button>
      </div>
    </Card>
  );
}
