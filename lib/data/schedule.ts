import {awardsChanged} from "./awards";
// Database reads/writes for the workout schedule.

import { supabase } from "@/lib/supabase";
import { normalizePlan } from "@/lib/schedule";
import type { PlanSkip, PlannedWorkout, PlannedWorkoutInput, RestDay } from "@/lib/types";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error?.message.includes("start_time"))
    throw new Error(
      "Workout times need a quick database update: run the latest supabase/schema.sql in the Supabase SQL Editor.",
    );
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export type Schedule = { plans: PlannedWorkout[]; skips: PlanSkip[]; restDays: RestDay[] };

export async function loadSchedule(): Promise<Schedule> {
  const [plans, skips, rest] = await Promise.all([
    db().from("planned_workouts").select("*").order("created_at", { ascending: true }),
    db().from("planned_workout_skips").select("*"),
    db().from("rest_days").select("id, rest_date"),
  ]);
  // Rest days are optional: until the rest_days table exists, the schedule
  // still works (the Rest day button reports the missing table).
  const restDays = rest.error?.message.includes("Could not find the table") ? [] : (check(rest) as RestDay[]);
  return { plans: check(plans) as PlannedWorkout[], skips: check(skips) as PlanSkip[], restDays };
}

export async function markRestDay(date: string): Promise<RestDay> {
  return scheduleChange(
    await db()
      .from("rest_days")
      .upsert({ rest_date: date }, { onConflict: "user_id,rest_date" })
      .select("id, rest_date")
      .single(),
  );
}

export async function unmarkRestDay(date: string): Promise<void> {
  scheduleChange(await db().from("rest_days").delete().eq("rest_date", date));
}

export async function createPlan(input: PlannedWorkoutInput, recordId?:string): Promise<PlannedWorkout> {
  return scheduleChange(await db().from("planned_workouts").insert({...normalizePlan(input),id:recordId}).select().single());
}

export async function updatePlan(id: string, input: PlannedWorkoutInput): Promise<PlannedWorkout> {
  return scheduleChange(await db().from("planned_workouts").update(normalizePlan(input)).eq("id", id).select().single());
}

export async function deletePlan(id: string): Promise<void> {
  scheduleChange(await db().from("planned_workouts").delete().eq("id", id));
}

export async function skipPlan(planId: string, date: string): Promise<PlanSkip> {
  return scheduleChange(
    await db()
      .from("planned_workout_skips")
      .upsert({ plan_id: planId, skip_date: date }, { onConflict: "plan_id,skip_date" })
      .select()
      .single(),
  );
}

export async function unskipPlan(planId: string, date: string): Promise<void> {
  scheduleChange(await db().from("planned_workout_skips").delete().eq("plan_id", planId).eq("skip_date", date));
}

function scheduleChange<T>(result:Parameters<typeof check<T>>[0]):T{
  const row=check(result);
  awardsChanged();
  return row;
}

export function scheduleError(err: Error): string {
  if (err.message.includes("rest_days"))
    return "Rest days need a new table. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  if (err.message.includes("planned_workout"))
    return "The schedule tables don't exist yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload.";
  return err.message;
}

export async function setOccurrence(
  id: string,
  date: string,
  action: "start" | "reminder",
  value: import("../notifications").Timing | null = null,
): Promise<PlannedWorkout> {
  return check(
    await db().rpc("set_workout_occurrence", { plan: id, day_key: date, action, options: value }).single(),
  ) as PlannedWorkout;
}
export type DayEvent = {
  id: string;
  event_date: string;
  title: string;
  start_time: string;
  reminder: import("../notifications").Timing | null;
  publish: boolean;
};
export async function listEvents(start: string, end: string): Promise<DayEvent[]> {
  return check(
    await db()
      .from("schedule_events")
      .select("*")
      .gte("event_date", start)
      .lte("event_date", end)
      .order("start_time"),
  );
}
export async function saveEvent({ id, ...data }: DayEvent): Promise<DayEvent> {
  const table = db().from("schedule_events");
  return check(await (id ? table.update(data).eq("id", id) : table.insert(data)).select().single());
}
export async function removeEvent(id: string) {
  check(await db().from("schedule_events").delete().eq("id", id));
}
