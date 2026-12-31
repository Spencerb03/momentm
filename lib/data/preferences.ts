// Database reads/writes for general preferences (profiles.preferences).

import { supabase } from "@/lib/supabase";
import { cleanPrefs, type Preferences } from "@/lib/preferences";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

/** The account's saved preferences, or null if none are saved yet. */
export async function getPreferences(): Promise<Preferences | null> {
  const { data, error } = await db().from("profiles").select("preferences").maybeSingle();
  if (error) throw new Error(prefsError(error.message));
  return data?.preferences ? cleanPrefs(data.preferences) : null;
}

/** Saves only the preferences column (the rest of the profile is untouched). */
export async function savePreferences(p: Preferences, editingNotifications = false): Promise<void> {
  // An unrelated edit from an older tab must not replace the account’s alert choices.
  if (!editingNotifications) {
    p = { ...p, notifications: (await getPreferences())?.notifications };
  }
  const { error } = await db().from("profiles").upsert({ preferences: cleanPrefs(p) }, { onConflict: "user_id" });
  if (error) throw new Error(prefsError(error.message));
}

export function prefsError(message: string): string {
  if (message.includes("preferences") || message.includes("profiles"))
    return "Preferences can't be saved to your account yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return message;
}
