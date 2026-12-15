// Database reads/writes for the calendar subscription link (one private
// token per user; see supabase/schema.sql, Stage 26).

import { supabase } from "@/lib/supabase";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

function friendly(message: string): Error {
  if (message.includes("calendar_feeds") || message.includes("Could not find the table"))
    return new Error("Calendar sync needs a quick database update: run the latest supabase/schema.sql in the Supabase SQL Editor.");
  return new Error(message);
}

/** The current feed token, or null when calendar sync is off. */
export async function getFeedToken(): Promise<string | null> {
  const { data, error } = await db().from("calendar_feeds").select("token").maybeSingle();
  if (error) throw friendly(error.message);
  return (data?.token as string | undefined) ?? null;
}

/** Turns calendar sync on, or gives it a new link (the old one stops working). */
export async function newFeedToken(): Promise<string> {
  const token = crypto.randomUUID();
  const { data, error } = await db()
    .from("calendar_feeds")
    .upsert({ token }, { onConflict: "user_id" })
    .select("token")
    .single();
  if (error) throw friendly(error.message);
  return data.token as string;
}

/** Turns calendar sync off: the link stops working. */
export async function deleteFeedToken(): Promise<void> {
  const { error } = await db().from("calendar_feeds").delete().not("token", "is", null);
  if (error) throw friendly(error.message);
}
