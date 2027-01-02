import {awardsChanged} from "./awards";
// All database reads/writes for habits. Pages call these functions instead of
// talking to Supabase directly, so storage details live in one place.
// Row Level Security (supabase/schema.sql) guarantees each user only ever
// touches their own rows; user_id is filled in by the database.

import { supabase } from "@/lib/supabase";
import type { Habit, HabitInput } from "@/lib/types";
import { cleanGoalHistory, nextGoalHistory, normalizeHabit } from "@/lib/habits";
import { todayKey } from "@/lib/dates";

// Postgres "numeric" can arrive as a string; make sure math works on numbers.
const toHabit = (row: Habit): Habit => ({
  ...row,
  target: Number(row.target),
  goal_history: cleanGoalHistory(row.goal_history),
});

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

/** All of the user's habits (active and archived), oldest first. */
export async function listHabits(): Promise<Habit[]> {
  const { data, error } = await db()
    .from("habits")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data as Habit[]).map(toHabit);
}

export async function createHabit(input: HabitInput,id?:string): Promise<Habit> {
  const { data, error } = await db()
    .from("habits")
    .insert({...normalizeHabit(input),...(id?{id}:{})})
    .select()
    .single();
  if (error) throw new Error(error.message);
  awardsChanged();
  return toHabit(data as Habit);
}

/** Saves edits; a changed goal keeps the old one for past days (goal_history). */
export async function updateHabit(old: Habit, input: HabitInput): Promise<Habit> {
  const next = normalizeHabit(input);
  const history = nextGoalHistory(old, next, todayKey());
  const same = JSON.stringify(history) === JSON.stringify(old.goal_history ?? []);
  try {
    return await patchHabit(old.id, same ? next : { ...next, goal_history: history });
  } catch (err) {
    if (err instanceof Error && err.message.includes("goal_history"))
      throw new Error(
        "Changing a goal needs a quick database update: run the latest supabase/schema.sql in the Supabase SQL Editor, then try again.",
      );
    throw err;
  }
}

export async function archiveHabit(id: string): Promise<Habit> {
  return patchHabit(id, { archived_at: new Date().toISOString() });
}

export async function restoreHabit(id: string): Promise<Habit> {
  return patchHabit(id, { archived_at: null });
}

/** Permanently removes the habit (and, once Stage 3 exists, its logs). */
export async function deleteHabit(id: string): Promise<void> {
  const { error } = await db().from("habits").delete().eq("id", id);
  if (error) throw new Error(error.message);
  awardsChanged();
}

async function patchHabit(id: string, changes: Partial<Habit>): Promise<Habit> {
  const { data, error } = await db()
    .from("habits")
    .update(changes)
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  awardsChanged();
  return toHabit(data as Habit);
}

export async function snoozeHabit(id:string,minutes:number){
  const {error}=await db().rpc("snooze_habit",{habit:id,minutes});
  if(error) throw new Error(error.message);
}
