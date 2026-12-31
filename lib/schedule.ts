// Workout schedule rules (pure functions).
// - One-time plans happen on plan_date.
// - Repeating plans happen on their weekdays (0 = Monday … 6 = Sunday) from
//   start_date on, except skipped dates.
// - A planned workout is done when a workout of the same activity is logged
//   that day. Two runs planned on one day need two logged runs.
// - A start time is optional ("any time that day"). A day's plans are listed
//   by time, with untimed ones last. Only timed plans go to the phone
//   calendar (lib/calendarFeed.ts).

import { parseDateKey } from "./dates";
import type { PlanSkip, PlannedWorkout, PlannedWorkoutInput, Workout } from "./types";

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(date: string): number {
  return (parseDateKey(date).getDay() + 6) % 7;
}

export function happensOn(p: PlannedWorkout, date: string, skips: PlanSkip[]): boolean {
  if (p.plan_date) return p.plan_date === date;
  if (!p.weekdays || date < p.start_date) return false;
  if (!p.weekdays.includes(weekdayIndex(date))) return false;
  return !skips.some((s) => s.plan_id === p.id && s.skip_date === date);
}

export type PlanStatus = "done" | "missed" | "planned";
export type Occurrence = { plan: PlannedWorkout; status: PlanStatus };

/** The day's planned workouts with done / missed / planned status. */
export function occurrencesOn(
  plans: PlannedWorkout[],
  skips: PlanSkip[],
  workouts: Workout[],
  date: string,
  today: string,
): Occurrence[] {
  const day = plans
    .filter((p) => happensOn(p, date, skips))
    .sort(
      (a, b) =>
        (planTime(a) ?? "99").localeCompare(planTime(b) ?? "99") ||
        a.activity.localeCompare(b.activity) ||
        a.created_at.localeCompare(b.created_at),
    );
  const logged = new Map<string, number>();
  for (const w of workouts) if (w.workout_date === date) logged.set(w.activity, (logged.get(w.activity) ?? 0) + 1);
  const used = new Map<string, number>();
  return day.map((plan) => {
    const n = used.get(plan.activity) ?? 0;
    used.set(plan.activity, n + 1);
    const status: PlanStatus = n < (logged.get(plan.activity) ?? 0) ? "done" : date < today ? "missed" : "planned";
    return { plan, status };
  });
}

/** "Every Mon, Thu" / "Every day" / "Weekdays" for repeating plans. */
export function describeRepeat(p: Pick<PlannedWorkout, "weekdays">): string {
  const days = [...(p.weekdays ?? [])].sort();
  if (days.length === 7) return "Every day";
  if (days.join() === "0,1,2,3,4") return "Weekdays";
  if (days.join() === "5,6") return "Weekends";
  return `Every ${days.map((d) => WEEKDAYS[d]).join(", ")}`;
}

/** "18:30:00" / "18:30" → "18:30"; anything else → null. */
export function planTime(p: Pick<PlannedWorkout, "start_time">): string | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)/.exec(p.start_time ?? "");
  return m ? `${m[1]}:${m[2]}` : null;
}

/** "18:30" → "6:30 PM" (or "18:30" where the device uses a 24-hour clock). */
export function formatClock(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function validatePlan(p: PlannedWorkoutInput): string | null {
  if (p.plan_date === null && (!p.weekdays || p.weekdays.length === 0)) return "Pick at least one day of the week.";
  if (p.start_time && !planTime(p)) return "Choose a valid start time, or leave it blank.";
  if (p.plan_date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(p.plan_date)) return "Choose a date.";
  if (p.duration_minutes !== null && !(Number.isInteger(p.duration_minutes) && p.duration_minutes >= 1 && p.duration_minutes <= 600))
    return "Duration must be a whole number of minutes (1–600), or leave it blank.";
  if (p.distance!=null && (!(p.distance>0 && p.distance<=999999.99)||!p.distance_unit)) return "Check the planned distance.";
  if (p.note && p.note.trim().length > 80) return "Note must be 80 characters or fewer.";
  return null;
}

/** Builds the saved object field by field. */
export function normalizePlan(p: PlannedWorkoutInput): PlannedWorkoutInput {
  const oneTime = p.plan_date !== null;
  return {
    ...(p.reminder!==undefined?{reminder:p.reminder}:{}),
    ...(p.distance!==undefined?{distance:p.distance,distance_unit:p.distance?p.distance_unit:null}:{}),
    activity: p.activity,
    setting: p.activity === "cycle" ? p.setting ?? "indoor" : null,
    duration_minutes: p.duration_minutes,
    note: p.note?.trim() || null,
    plan_date: oneTime ? p.plan_date : null,
    weekdays: oneTime ? null : [...new Set(p.weekdays ?? [])].sort(),
    start_date: oneTime ? (p.plan_date as string) : p.start_date,
    start_time: planTime(p),
  };
}
