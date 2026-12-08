// All database reads/writes for habits. Pages call these functions instead of
// talking to Supabase directly, so storage details live in one place.
// Row Level Security (supabase/schema.sql) guarantees each user only ever
// touches their own rows; user_id is filled in by the database.

import { supabase } from "@/lib/supabase";
import type { Habit, HabitInput } from "@/lib/types";
import { normalizeHabit } from "@/lib/habits";

// Postgres "numeric" can arrive as a string; make sure math works on numbers.
const toHabit = (row: Habit): Habit => ({ ...row, target: Number(row.target) });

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

export async function createHabit(input: HabitInput): Promise<Habit> {
  const { data, error } = await db()
    .from("habits")
    .insert(normalizeHabit(input))
    .select()
    .single();
  if (error) throw new Error(error.message);
  return toHabit(data as Habit);
}

export async function updateHabit(id: string, input: HabitInput): Promise<Habit> {
  return patchHabit(id, normalizeHabit(input));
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
}

async function patchHabit(id: string, changes: Partial<Habit>): Promise<Habit> {
  const { data, error } = await db()
    .from("habits")
    .update(changes)
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return toHabit(data as Habit);
}
