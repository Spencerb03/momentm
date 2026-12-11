// Database reads/writes for the workout schedule.

import { supabase } from "@/lib/supabase";
import { normalizePlan } from "@/lib/schedule";
import type { PlanSkip, PlannedWorkout, PlannedWorkoutInput } from "@/lib/types";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export type Schedule = { plans: PlannedWorkout[]; skips: PlanSkip[] };

export async function loadSchedule(): Promise<Schedule> {
  const [plans, skips] = await Promise.all([
    db().from("planned_workouts").select("*").order("created_at", { ascending: true }),
    db().from("planned_workout_skips").select("*"),
  ]);
  return { plans: check(plans) as PlannedWorkout[], skips: check(skips) as PlanSkip[] };
}

export async function createPlan(input: PlannedWorkoutInput): Promise<PlannedWorkout> {
  return check(await db().from("planned_workouts").insert(normalizePlan(input)).select().single());
}

export async function updatePlan(id: string, input: PlannedWorkoutInput): Promise<PlannedWorkout> {
  return check(await db().from("planned_workouts").update(normalizePlan(input)).eq("id", id).select().single());
}

export async function deletePlan(id: string): Promise<void> {
  check(await db().from("planned_workouts").delete().eq("id", id));
}

export async function skipPlan(planId: string, date: string): Promise<PlanSkip> {
  return check(
    await db()
      .from("planned_workout_skips")
      .upsert({ plan_id: planId, skip_date: date }, { onConflict: "plan_id,skip_date" })
      .select()
      .single(),
  );
}

export async function unskipPlan(planId: string, date: string): Promise<void> {
  check(await db().from("planned_workout_skips").delete().eq("plan_id", planId).eq("skip_date", date));
}

export function scheduleError(err: Error): string {
  if (err.message.includes("planned_workout"))
    return "The schedule tables don't exist yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return err.message;
}
