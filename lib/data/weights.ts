import {awardsChanged} from "./awards";
// Database reads/writes for weigh-ins.
//
// Profile weight and weigh-ins stay linked: the profile's weight is always the
// most recent weigh-in (by date). Logging or deleting a weigh-in updates the
// profile; changing weight on the Profile logs it as today's weigh-in.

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
  await syncProfileWeight();
  awardsChanged();
  return toWeighIn(data as WeighIn);
}

export async function deleteWeighIn(id: string): Promise<void> {
  const { error } = await db().from("weigh_ins").delete().eq("id", id);
  if (error) throw new Error(weightError(error.message));
  await syncProfileWeight();
  awardsChanged();
}

/**
 * Copies the most recent weigh-in (latest date) to the profile's weight.
 * With no weigh-ins left, the profile keeps the weight it has.
 */
export async function syncProfileWeight(): Promise<void> {
  const { data, error } = await db()
    .from("weigh_ins")
    .select("weight_kg")
    .order("weigh_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return;
  const res = await db()
    .from("profiles")
    .upsert({ weight_kg: Number(data.weight_kg) }, { onConflict: "user_id" });
  if (res.error) throw new Error(res.error.message);
}

/**
 * Weight changed on the Profile: record it as today's weigh-in (replacing one
 * already logged today). Missing weigh-ins table: nothing to record.
 */
export async function logProfileWeight(date: string, weightKg: number): Promise<void> {
  const { error } = await db()
    .from("weigh_ins")
    .upsert({ weigh_date: date, weight_kg: weightKg }, { onConflict: "user_id,weigh_date" });
  if (error && !error.message.includes("Could not find the table")) throw new Error(weightError(error.message));
}

function weightError(message: string): string {
  if (message.includes("weigh_ins"))
    return "The weigh-ins table doesn't exist yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return message;
}
