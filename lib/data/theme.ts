// Database reads/writes for appearance settings (profiles.theme).

import { supabase } from "@/lib/supabase";
import { DEFAULT_SETTINGS, cleanSettings, type ThemeSettings } from "@/lib/themeColors";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

/** The account's saved settings, or null if none are saved yet. */
export async function getThemeSettings(): Promise<ThemeSettings | null> {
  const { data, error } = await db().from("profiles").select("theme").maybeSingle();
  if (error) throw new Error(themeError(error.message));
  if (data?.theme) return cleanSettings(data.theme);
  // Only new signups opt into Eucalyptus. Preserve legacy accounts without a saved theme.
  const { data: { session } } = await db().auth.getSession();
  return session?.user.user_metadata.initial_theme === "eucalyptus" ? DEFAULT_SETTINGS : null;
}

/** Saves only the theme column (the rest of the profile is untouched). */
export async function saveThemeSettings(s: ThemeSettings): Promise<void> {
  const { error } = await db().from("profiles").upsert({ theme: cleanSettings(s) }, { onConflict: "user_id" });
  if (error) throw new Error(themeError(error.message));
}

export function themeError(message: string): string {
  if (message.includes("theme") || message.includes("profiles"))
    return "Theme settings can't be saved to your account yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return message;
}
