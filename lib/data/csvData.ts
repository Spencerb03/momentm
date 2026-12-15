// Database reads/writes for Settings → Import & export.
// Rows are checked first (lib/csvImport.ts); these functions only save them,
// in batches so large files don't hit request limits. Days that already have
// data are replaced, as the preview warns.

import { supabase } from "@/lib/supabase";
import { parseDateKey } from "@/lib/dates";
import type { HabitLogRow, JournalRow, WeighInRow } from "@/lib/csvImport";
import type { WorkoutInput } from "@/lib/types";
import { syncProfileWeight } from "@/lib/data/weights";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

const BATCH = 500;

function batches<T>(list: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += BATCH) out.push(list.slice(i, i + BATCH));
  return out;
}

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/**
 * Saves habit check-ins. `clear` rows (a check-off habit marked "no") remove
 * that day's check-in. `starts` moves a habit's start back so stats and
 * charts count the imported days.
 */
export async function importHabitLogs(
  save: HabitLogRow[],
  clear: HabitLogRow[],
  starts: { id: string; start: string }[],
): Promise<void> {
  for (const s of starts) {
    const { error } = await db()
      .from("habits")
      .update({ created_at: parseDateKey(s.start).toISOString() })
      .eq("id", s.id);
    check(error);
  }
  for (const part of batches(save)) {
    const { error } = await db().from("habit_logs").upsert(part, { onConflict: "habit_id,log_date" });
    check(error);
  }
  const byHabit = new Map<string, string[]>();
  for (const r of clear) byHabit.set(r.habit_id, [...(byHabit.get(r.habit_id) ?? []), r.log_date]);
  for (const [habitId, days] of byHabit)
    for (const part of batches(days)) {
      const { error } = await db().from("habit_logs").delete().eq("habit_id", habitId).in("log_date", part);
      check(error);
    }
}

/** Replaces all workouts on `replaceDays`, then adds the imported ones. */
export async function importWorkouts(rows: WorkoutInput[], replaceDays: string[]): Promise<void> {
  for (const part of batches(replaceDays)) {
    const { error } = await db().from("workouts").delete().in("workout_date", part);
    check(error);
  }
  for (const part of batches(rows)) {
    const { error } = await db().from("workouts").insert(part);
    check(error);
  }
}

/** Saves weigh-ins (one per day), then updates the profile weight to the newest. */
export async function importWeighIns(rows: WeighInRow[]): Promise<void> {
  for (const part of batches(rows)) {
    const { error } = await db().from("weigh_ins").upsert(part, { onConflict: "user_id,weigh_date" });
    check(error);
  }
  await syncProfileWeight();
}

export async function importJournal(rows: JournalRow[]): Promise<void> {
  for (const part of batches(rows)) {
    const { error } = await db().from("journal_entries").upsert(part, { onConflict: "user_id,entry_date" });
    check(error);
  }
}
