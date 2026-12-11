// Database reads/writes for the user's profile (one row per user).

import { supabase } from "@/lib/supabase";
import { DEFAULT_PROFILE, normalizeProfile } from "@/lib/profile";
import type { Profile } from "@/lib/types";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

const toProfile = (row: Partial<Record<keyof Profile, unknown>>): Profile => ({
  ...DEFAULT_PROFILE,
  ...(row as Partial<Profile>),
  avoid: Array.isArray(row.avoid) ? (row.avoid as string[]) : [],
  height_cm: row.height_cm === null || row.height_cm === undefined ? null : Number(row.height_cm),
  weight_kg: row.weight_kg === null || row.weight_kg === undefined ? null : Number(row.weight_kg),
});

/** The saved profile, or the defaults if none has been saved yet. */
export async function getProfile(): Promise<Profile> {
  const { data, error } = await db().from("profiles").select("*").maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toProfile(data) : { ...DEFAULT_PROFILE };
}

/** Creates or updates the profile. */
export async function saveProfile(p: Profile): Promise<Profile> {
  const { data, error } = await db()
    .from("profiles")
    .upsert(normalizeProfile(p), { onConflict: "user_id" })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return toProfile(data);
}
