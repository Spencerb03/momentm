// Workout activity presets, validation, and display helpers (no database code).

import type { Activity, DistanceUnit, Workout, WorkoutInput } from "./types";

type ActivityInfo = {
  key: Activity;
  label: string;
  /** Distance units offered for this activity; empty = no distance field. */
  units: DistanceUnit[];
};

export const ACTIVITIES: ActivityInfo[] = [
  { key: "swim", label: "Swim", units: ["yd", "m"] },
  { key: "walk", label: "Walk", units: ["mi", "km"] },
  { key: "run", label: "Run", units: ["mi", "km"] },
  { key: "cycle", label: "Cycle", units: ["mi", "km"] },
  { key: "strength", label: "Strength", units: [] },
];

export const activityInfo = (a: Activity) => ACTIVITIES.find((x) => x.key === a)!;

export function planLabel(plan: {activity: Activity; setting?: Workout["setting"]}) {
  switch (plan.activity) {
    case "swim": return "Swimming";
    case "strength": return "Strength training";
    case "cycle": return plan.setting === "outdoor" ? "Bike ride" : "Cycling";
    default: return activityInfo(plan.activity)?.label ?? plan.activity;
  }
}

export const RATING_LABELS: Record<"difficulty" | "enjoyment", string[]> = {
  difficulty: ["Very easy", "Easy", "Moderate", "Hard", "Very hard"],
  enjoyment: ["Didn't enjoy", "Meh", "Okay", "Good", "Loved it"],
};

/** A blank workout; duration and difficulty start at the user's defaults (Settings → General). */
export function emptyWorkout(
  date: string,
  defaults: { duration: number; difficulty: number | null } = { duration: 30, difficulty: null },
): WorkoutInput {
  return {
    workout_date: date,
    activity: "run",
    duration_minutes: defaults.duration,
    distance: null,
    distance_unit: null,
    setting: null,
    difficulty: defaults.difficulty,
    enjoyment: null,
    notes: null,
  };
}

/** Returns an error message, or null if the input is valid. */
export function validateWorkout(w: WorkoutInput, today: string): string | null {
  if(w.activity==="strength" && w.completed_sets?.some(s=>!s.name.trim() || !Number.isInteger(s.sets) || s.sets<1 || s.sets>999 ||
    !Number.isInteger(s.reps) || s.reps<0 || s.reps>99999 || (!s.reps && !s.seconds) ||
    !Number.isFinite(s.weight) || s.weight<0 || s.weight>99999 || (s.weight>0 && !s.reps) ||
    !Number.isInteger(s.seconds??0) || (s.seconds??0)<0 || (s.seconds??0)>86400))
    return "Check each exercise name, set count and reps or hold time. Weighted sets need reps.";
  if (!w.workout_date) return "Pick a date.";
  if (w.workout_date > today) return "Workouts can't be logged in the future.";
  if (!Number.isInteger(w.duration_minutes) || w.duration_minutes < 1 || w.duration_minutes > 600)
    return "Duration must be a whole number of minutes between 1 and 600.";
  if (w.distance !== null && (!Number.isFinite(w.distance) || w.distance <= 0))
    return "Distance must be greater than 0 (or left empty).";
  if (w.notes && w.notes.length > 1000) return "Notes must be 1000 characters or fewer.";
  return null;
}

/** Cleans input before saving; builds the object field by field so extra
 *  properties from an existing workout (id, created_at, ...) are never sent. */
export function normalizeWorkout(w: WorkoutInput): WorkoutInput {
  const units = activityInfo(w.activity).units;
  const hasDistance = units.length > 0 && w.distance !== null;
  return {
    ...(w.completed_sets!==undefined?{completed_sets:w.activity==="strength"?w.completed_sets.map(s=>({...s,name:s.name.trim()})):[]}:{}),
    workout_date: w.workout_date,
    activity: w.activity,
    duration_minutes: w.duration_minutes,
    distance: hasDistance ? w.distance : null,
    distance_unit: hasDistance
      ? w.distance_unit && units.includes(w.distance_unit)
        ? w.distance_unit
        : units[0]
      : null,
    setting: w.setting,
    difficulty: w.difficulty,
    enjoyment: w.enjoyment,
    notes: w.notes?.trim() || null,
  };
}

/** 95 → "1 h 35 min", 30 → "30 min". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** One-line summary, e.g. "45 min · 2.5 mi · Outdoor". */
export function describeWorkout(w: Workout): string {
  const parts = [formatDuration(w.duration_minutes)];
  if (w.distance !== null) parts.push(`${Number(w.distance)} ${w.distance_unit}`);
  if (w.setting) parts.push(w.setting === "indoor" ? "Indoor" : "Outdoor");
  return parts.join(" · ");
}

/** A favorite, ready to log again on `date`: keeps activity, duration, and
 *  setting; distance, ratings, and notes start blank so they can be filled in fresh. */
export function copyWorkout(w: Workout, date: string): WorkoutInput {
  return {
    workout_date: date,
    activity: w.activity,
    duration_minutes: w.duration_minutes,
    distance: null,
    distance_unit: w.distance_unit,
    setting: w.setting,
    difficulty: null,
    enjoyment: null,
    notes: null,
  };
}
