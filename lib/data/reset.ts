// Full data reset (Settings → Reset data): permanently deletes the signed-in
// user's tracked data and history. Keeps the account, profile, and settings
// (theme, layout, preferences). Row Level Security limits every delete to the
// user's own rows.

import { supabase } from "@/lib/supabase";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

/**
 * Deleted in this order; children go with their parents (on delete cascade):
 * challenges → requirements, checks, cheat days, pauses, exemptions;
 * habits → habit logs; planned workouts → skipped days.
 */
export const RESET_TABLES = [
  { table: "challenges", label: "challenges" },
  { table: "habits", label: "habits (and their logs)" },
  { table: "planned_workouts", label: "planned workouts" },
  { table: "food_entries", label: "food log" },
  { table: "saved_meals", label: "saved meals" },
  { table: "saved_barcodes", label: "saved barcodes" },
  { table: "nutrition_goals", label: "nutrition goals and history" },
  { table: "workouts", label: "workouts" },
  { table: "journal_entries", label: "journal entries" },
  { table: "day_reviews", label: "end-of-day reviews" },
  { table: "weigh_ins", label: "weigh-ins" },
  { table: "rest_days", label: "rest days" },
] as const;

export type ResetResult = { deleted: { label: string; count: number }[]; failed: string[] };

export async function resetAllData(): Promise<ResetResult> {
  const result: ResetResult = { deleted: [], failed: [] };
  for (const { table, label } of RESET_TABLES) {
    // supabase-js requires a filter on delete; "user_id is not null" matches every row.
    const { error, count } = await db().from(table).delete({ count: "exact" }).not("user_id", "is", null);
    if (error) {
      // A table that was never created has nothing to delete.
      if (error.message.includes("Could not find the table")) continue;
      result.failed.push(`${label}: ${error.message}`);
    } else {
      result.deleted.push({ label, count: count ?? 0 });
    }
  }
  return result;
}

/** The typed word that unlocks the reset button. */
export const RESET_WORD = "RESET";
