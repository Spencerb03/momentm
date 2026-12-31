"use client";
import BrandMark from "@/components/BrandMark";
// Email + password sign in / create account, handled entirely by Supabase Auth.

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { APP_NAME, APP_TAGLINE } from "@/lib/navigation";
import { useAuth } from "./AuthProvider";

type Mode = "signin" | "signup";

export default function LoginForm() {
  const { session, loading } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  // Already signed in? Go to the dashboard.
  useEffect(() => {
    if (!loading && session) router.replace("/today");
  }, [loading, session, router]);

  if (!supabase) return null;
  const client = supabase;
  const isSignUp = mode === "signup";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    setBusy(true);
    if (isSignUp) {
      const { data, error } = await client.auth.signUp({ email, password, options: { data: { initial_theme: "eucalyptus" } } });
      if (error) setMessage(error.message);
      else if (!data.session) {
        // Supabase returns no session while "Confirm email" is turned on.
        setMessage(
          "Account created. Supabase wants the email confirmed first: check your inbox, or turn off “Confirm email” in Supabase → Authentication → Sign In / Providers → Email.",
        );
      }
    } else {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) setMessage(error.message);
    }
    // On success the AuthProvider sees the new session and the effect above redirects.
    setBusy(false);
  }

  return (
    <div className="auth-page">
      <div className="auth-brand">
        <span className="brand-name"><BrandMark />{APP_NAME}</span>
        <span className="brand-tagline">{APP_TAGLINE}</span>
      </div>

      <section className="card auth-card">
        <h1>{isSignUp ? "Create an account" : "Sign in"}</h1>

        <form className="form" onSubmit={handleSubmit}>
          <label className="field">
            <span>Email</span>
            <input
              className="input"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              className="input"
              type="password"
              autoComplete={isSignUp ? "new-password" : "current-password"}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {isSignUp && <small className="muted">At least 6 characters.</small>}
          </label>

          {message && (
            <p className="form-message" role="alert">
              {message}
            </p>
          )}

          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Please wait…" : isSignUp ? "Create account" : "Sign in"}
          </button>
        </form>

        <p className="auth-switch">
          {isSignUp ? "Already have an account?" : "New here?"}{" "}
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setMode(isSignUp ? "signin" : "signup");
              setMessage("");
            }}
          >
            {isSignUp ? "Sign in" : "Create an account"}
          </button>
        </p>
      </section>

    </div>
  );
}
