// Database reads/writes for dashboard & layout settings (profiles.layout).

import { supabase } from "@/lib/supabase";
import { cleanLayout, type LayoutSettings } from "@/lib/layout";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

/** The account's saved layout, or null if none is saved yet. */
export async function getLayoutSettings(): Promise<LayoutSettings | null> {
  const { data, error } = await db().from("profiles").select("layout").maybeSingle();
  if (error) throw new Error(layoutError(error.message));
  return data?.layout ? cleanLayout(data.layout) : null;
}

/** Saves only the layout column (the rest of the profile is untouched). */
export async function saveLayoutSettings(l: LayoutSettings): Promise<void> {
  const { error } = await db().from("profiles").upsert({ layout: cleanLayout(l) }, { onConflict: "user_id" });
  if (error) throw new Error(layoutError(error.message));
}

export function layoutError(message: string): string {
  if (message.includes("layout") || message.includes("profiles"))
    return "Layout settings can't be saved to your account yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return message;
}
