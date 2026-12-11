// How logged workouts count toward habits (calculated live, never copied
// into habit_logs, so editing or deleting a workout updates habits too).
//
// A habit counts workouts when its workout_activities is set ("any" or a list
// of activities). The habit's unit decides what a workout adds:
//   checkbox habit     → 1 per workout (daily: done; weekly: times per week)
//   minutes / hours    → the workout's duration
//   mi / km / yd / m   → the workout's distance, converted to the habit's unit

import type { DistanceUnit, Habit, HabitInput, HabitLog, Workout } from "./types";

export type WorkoutMeasure = "count" | "minutes" | "hours" | DistanceUnit;

const UNIT_WORDS: Record<string, WorkoutMeasure> = {
  min: "minutes", mins: "minutes", minute: "minutes", minutes: "minutes",
  h: "hours", hr: "hours", hrs: "hours", hour: "hours", hours: "hours",
  mi: "mi", mile: "mi", miles: "mi",
  km: "km", kilometer: "km", kilometers: "km", kilometre: "km", kilometres: "km",
  yd: "yd", yds: "yd", yard: "yd", yards: "yd",
  m: "m", meter: "m", meters: "m", metre: "m", metres: "m",
};

const METERS: Record<DistanceUnit, number> = { mi: 1609.344, km: 1000, yd: 0.9144, m: 1 };

/** What workouts would add to this habit, or null if its unit can't use workouts. */
export function workoutMeasure(h: Pick<HabitInput, "tracking_type" | "unit">): WorkoutMeasure | null {
  if (h.tracking_type === "checkbox") return "count";
  return UNIT_WORDS[(h.unit ?? "").trim().toLowerCase()] ?? null;
}

/** Plain-English description for the habit form. */
export function describeMeasure(m: WorkoutMeasure, weekly: boolean): string {
  if (m === "count") return weekly ? "Each workout counts as one time." : "Any matching workout marks the day done.";
  if (m === "minutes" || m === "hours") return `Workout time is added (in ${m}).`;
  return `Workout distance is added (converted to ${m}).`;
}

export function countsActivity(h: Pick<Habit, "workout_activities">, activity: string): boolean {
  const list = h.workout_activities;
  return !!list && (list.includes("any") || list.includes(activity));
}

/** What one workout adds to one habit (0 if it doesn't count). */
export function workoutContribution(h: Habit, w: Workout): number {
  if (!countsActivity(h, w.activity)) return 0;
  const m = workoutMeasure(h);
  if (m === null) return 0;
  if (m === "count") return 1;
  if (m === "minutes") return w.duration_minutes;
  if (m === "hours") return round(w.duration_minutes / 60);
  if (w.distance === null || !w.distance_unit) return 0;
  return round((w.distance * METERS[w.distance_unit]) / METERS[m]);
}

const round = (n: number) => Math.round(n * 100) / 100;

/** (habitId, date) → amount added by workouts that day. */
export type Credit = (habitId: string, date: string) => number;

export function buildCredit(habits: Habit[], workouts: Workout[]): Credit {
  const totals = new Map<string, number>();
  for (const h of habits) {
    if (!h.workout_activities) continue;
    for (const w of workouts) {
      const add = workoutContribution(h, w);
      if (add > 0) {
        const key = `${h.id}|${w.workout_date}`;
        totals.set(key, round((totals.get(key) ?? 0) + add));
      }
    }
  }
  return (habitId, date) => totals.get(`${habitId}|${date}`) ?? 0;
}

export const NO_CREDIT: Credit = () => 0;

/**
 * Habit logs with workout amounts added in (for stats). Days with only
 * workouts get a synthetic entry.
 */
export function mergeWorkoutLogs(habits: Habit[], logs: HabitLog[], workouts: Workout[]): HabitLog[] {
  const extra = new Map<string, { habit_id: string; log_date: string; value: number }>();
  for (const h of habits) {
    if (!h.workout_activities) continue;
    for (const w of workouts) {
      const add = workoutContribution(h, w);
      if (add <= 0) continue;
      const key = `${h.id}|${w.workout_date}`;
      const cur = extra.get(key) ?? { habit_id: h.id, log_date: w.workout_date, value: 0 };
      cur.value = round(cur.value + add);
      extra.set(key, cur);
    }
  }
  const merged = logs.map((l) => {
    const key = `${l.habit_id}|${l.log_date}`;
    const e = extra.get(key);
    if (!e) return l;
    extra.delete(key);
    return { ...l, value: round(l.value + e.value) };
  });
  for (const e of extra.values()) {
    merged.push({ id: `workout-${e.habit_id}-${e.log_date}`, user_id: "", created_at: "", updated_at: "", ...e });
  }
  return merged;
}

/** A day's combined value: hand-logged + workouts (null when neither). */
export function combinedValue(log: HabitLog | undefined, fromWorkouts: number): number | null {
  if (!log && fromWorkouts === 0) return null;
  return round((log?.value ?? 0) + fromWorkouts);
}
