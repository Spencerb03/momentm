import {awardsChanged} from "./awards";
// All database reads/writes for habit logs (one row per habit per day).
// Row Level Security only lets a user log against their own habits.

import { supabase } from "@/lib/supabase";
import type { HabitLog } from "@/lib/types";

// Postgres "numeric" can arrive as a string; make sure math works on numbers.
const toLog = (row: HabitLog): HabitLog => ({ ...row, value: Number(row.value) });

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

const PAGE = 1000; // Supabase returns at most 1000 rows per request by default

/** Logs between two date keys, inclusive (e.g. one week, or all history).
 *  Fetches in pages so long histories aren't cut off at 1000 rows. */
export async function listLogsBetween(start: string, end: string): Promise<HabitLog[]> {
  const all: HabitLog[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db()
      .from("habit_logs")
      .select("*")
      .gte("log_date", start)
      .lte("log_date", end)
      .order("log_date", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    all.push(...(data as HabitLog[]).map(toLog));
    if (data.length < PAGE) return all;
  }
}

/**
 * Sets a habit's value for a day: creates the day's row, or updates it if it
 * already exists ("upsert"). The database then refreshes updated_at.
 */
export async function setLogValue(
  habitId: string,
  logDate: string,
  value: number,
): Promise<HabitLog> {
  const { data, error } = await db()
    .from("habit_logs")
    .upsert({ habit_id: habitId, log_date: logDate, value }, { onConflict: "habit_id,log_date" })
    .select()
    .single();
  if (error) throw new Error(error.message);
  awardsChanged();
  return toLog(data as HabitLog);
}

/** Removes a day's entry (e.g. unchecking a checkbox habit). */
export async function clearLog(habitId: string, logDate: string): Promise<void> {
  const { error } = await db()
    .from("habit_logs")
    .delete()
    .eq("habit_id", habitId)
    .eq("log_date", logDate);
  if (error) throw new Error(error.message);
  awardsChanged();
}
