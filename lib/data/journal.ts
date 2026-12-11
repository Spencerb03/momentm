// Database reads/writes for the daily journal.

import { supabase } from "@/lib/supabase";
import type { JournalEntry } from "@/lib/types";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

export async function getEntry(date: string): Promise<JournalEntry | null> {
  const { data, error } = await db().from("journal_entries").select("*").eq("entry_date", date).maybeSingle();
  if (error) throw new Error(error.message);
  return data as JournalEntry | null;
}

/** Entries between two dates (inclusive), newest first. */
export async function listEntriesBetween(start: string, end: string): Promise<JournalEntry[]> {
  const { data, error } = await db()
    .from("journal_entries")
    .select("*")
    .gte("entry_date", start)
    .lte("entry_date", end)
    .order("entry_date", { ascending: false });
  if (error) throw new Error(error.message);
  return data as JournalEntry[];
}

/** Creates or updates the day's entry. */
export async function saveEntry(date: string, body: string, mood: number | null): Promise<JournalEntry> {
  const { data, error } = await db()
    .from("journal_entries")
    .upsert({ entry_date: date, body, mood }, { onConflict: "user_id,entry_date" })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as JournalEntry;
}

export async function deleteEntry(date: string): Promise<void> {
  const { error } = await db().from("journal_entries").delete().eq("entry_date", date);
  if (error) throw new Error(error.message);
}

export function journalError(err: Error): string {
  if (err.message.includes("journal_entries"))
    return "The journal table doesn't exist yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return err.message;
}
