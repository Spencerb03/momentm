// Database reads/writes for weigh-ins.

import { supabase } from "@/lib/supabase";
import type { WeighIn } from "@/lib/types";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

const toWeighIn = (row: WeighIn): WeighIn => ({ ...row, weight_kg: Number(row.weight_kg) });

/** All weigh-ins, oldest first. Before the table exists, there are none. */
export async function listWeighIns(): Promise<WeighIn[]> {
  const { data, error } = await db().from("weigh_ins").select("*").order("weigh_date");
  if (error) {
    if (error.message.includes("Could not find the table")) return [];
    throw new Error(error.message);
  }
  return (data as WeighIn[]).map(toWeighIn);
}

/** Saves the day's weigh-in (replaces one already logged that day). */
export async function saveWeighIn(date: string, weightKg: number): Promise<WeighIn> {
  const { data, error } = await db()
    .from("weigh_ins")
    .upsert({ weigh_date: date, weight_kg: weightKg }, { onConflict: "user_id,weigh_date" })
    .select()
    .single();
  if (error) throw new Error(weightError(error.message));
  return toWeighIn(data as WeighIn);
}

export async function deleteWeighIn(id: string): Promise<void> {
  const { error } = await db().from("weigh_ins").delete().eq("id", id);
  if (error) throw new Error(weightError(error.message));
}

function weightError(message: string): string {
  if (message.includes("weigh_ins"))
    return "The weigh-ins table doesn't exist yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return message;
}
