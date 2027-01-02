import {awardsChanged} from "./awards";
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
export async function saveEntry(date: string, body: string, mood: number | null, original: JournalEntry | null): Promise<JournalEntry> {
  const table = db().from("journal_entries");
  const write = original
    ? table.update({body,mood}).eq("id",original.id).eq("updated_at",original.updated_at)
    : table.insert({entry_date:date,body,mood});
  const {data,error} = await write.select().maybeSingle();
  if (error && error.code !== "23505") throw new Error(error.message);
  if (!data) throw new Error("This entry changed elsewhere. Reopen the day to review it. Your draft is still saved.");
  awardsChanged();
  return data as JournalEntry;
}

export async function deleteEntry(original: JournalEntry): Promise<void> {
  const { data,error } = await db().from("journal_entries").delete()
    .eq("id",original.id).eq("updated_at",original.updated_at).select("id").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("This entry changed elsewhere. Reopen the day before deleting.");
  awardsChanged();
}

export function journalError(err: Error): string {
  if (err.message.includes("journal_entries"))
    return "The journal table doesn't exist yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return err.message;
}
