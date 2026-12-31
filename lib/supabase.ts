// The one place the app creates its Supabase connection.
// Pages and components should not import this directly; later stages will add
// data functions (e.g. lib/data/habits.ts) that use it, so the database can
// change without rewriting pages.
//
// Values come from .env.local (see .env.example). The publishable key is safe
// to expose in the browser: Row Level Security on each table decides what a
// user can actually read or write.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigured = Boolean(url && key);

// Only created when the env vars exist, so a missing .env.local shows a clear
// message instead of crashing the app.
export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;
