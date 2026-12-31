"use client";
import BrandMark from "@/components/BrandMark";
// Decides what frame a page gets:
// - /login is shown on its own (no navigation).
// - Every other page requires a signed-in user and is wrapped in the AppShell.
//   Signed-out visitors are sent to /login.

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { supabaseConfigured } from "@/lib/supabase";
import AppShell from "@/components/AppShell";
import { useAuth } from "./AuthProvider";

const PUBLIC_PATHS = ["/login"];

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, loading } = useAuth();
  const isPublic = PUBLIC_PATHS.includes(pathname);

  useEffect(() => {
    if (supabaseConfigured && !isPublic && !loading && !session) {
      router.replace("/login");
    }
  }, [isPublic, loading, session, router]);

  if (!supabaseConfigured) return <SetupNotice />;
  if (isPublic) return <>{children}</>;
  if (loading || !session) return <div className="launch" role="status"><BrandMark match={false} /><span className="visually-hidden">Opening MOMENTM…</span></div>;
  return <AppShell key={session.user.id}>{children}</AppShell>;
}

function SetupNotice() {
  return (
    <div className="auth-page">
      <section className="card auth-card">
        <h1>Connect Supabase</h1>
        <p className="muted">
          Copy <code>.env.example</code> to <code>.env.local</code>, add your Supabase
          project URL and publishable key, then restart <code>npm run dev</code>.
        </p>
      </section>
    </div>
  );
}
