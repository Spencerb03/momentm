// Habit presets and display helpers (no database code here).

import { workoutMeasure } from "./workoutCredit";
import type { Habit, HabitInput } from "./types";

export const PRESET_CATEGORIES = [
  { key: "exercise", label: "Exercise" },
  { key: "hydration", label: "Hydration" },
  { key: "reading", label: "Reading" },
  { key: "nutrition", label: "Nutrition" },
  { key: "sleep", label: "Sleep" },
  { key: "general", label: "General" },
] as const;

export function isPresetCategory(category: string) {
  return PRESET_CATEGORIES.some((c) => c.key === category);
}

/** "hydration" → "Hydration"; custom categories are shown as typed. */
export function categoryLabel(category: string) {
  return PRESET_CATEGORIES.find((c) => c.key === category)?.label ?? category;
}

/** Starting values for the "New habit" form. */
export const EMPTY_HABIT: HabitInput = {
  name: "",
  category: "general",
  tracking_type: "checkbox",
  goal_direction: "at_least",
  target: 1,
  unit: null,
  frequency: "daily",
  workout_activities: null,
};

/** Human-readable goal, e.g. "At least 100 oz per day" or "Daily". */
export function describeGoal(h: HabitInput | Habit) {
  const period = h.frequency === "daily" ? "day" : "week";
  if (h.tracking_type === "checkbox") {
    if (h.frequency === "daily") return "Every day";
    const times = h.target === 1 ? "time" : "times";
    const dir = h.goal_direction === "at_least" ? "At least" : "At most";
    return `${dir} ${formatNumber(h.target)} ${times} per week`;
  }
  const dir = h.goal_direction === "at_least" ? "At least" : "At most";
  const unit = h.unit ? ` ${h.unit}` : "";
  return `${dir} ${formatNumber(h.target)}${unit} per ${period}`;
}

function formatNumber(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "");
}

/** Returns an error message, or null if the input is valid. */
export function validateHabit(h: HabitInput): string | null {
  if (!h.name.trim()) return "Give the habit a name.";
  if (h.name.trim().length > 80) return "Name must be 80 characters or fewer.";
  if (!h.category.trim()) return "Choose or type a category.";
  if (h.category.trim().length > 40) return "Category must be 40 characters or fewer.";
  if (!Number.isFinite(h.target) || h.target < 0) return "Target must be a number of 0 or more.";
  if (h.goal_direction === "at_least" && h.target <= 0)
    return "A minimum goal must be greater than 0.";
  if (h.unit && h.unit.length > 20) return "Unit must be 20 characters or fewer.";
  if (h.unit && /\d/.test(h.unit))
    return "Unit should be a word, not a number. Put the amount in Target (e.g. Target 100, Unit oz).";
  return null;
}

/** Cleans form input before saving (trims text, fixes checkbox-daily target). */
export function normalizeHabit(h: HabitInput): HabitInput {
  const isCheckbox = h.tracking_type === "checkbox";
  const dailyCheckbox = isCheckbox && h.frequency === "daily";
  // Build the object field by field so extra properties (id, created_at, ...)
  // from an existing habit are never sent back to the database.
  return {
    name: h.name.trim(),
    category: h.category.trim(),
    tracking_type: h.tracking_type,
    frequency: h.frequency,
    unit: isCheckbox ? null : h.unit?.trim() || null,
    // A daily checkbox habit is simply "done once today".
    target: dailyCheckbox ? 1 : h.target,
    goal_direction: dailyCheckbox ? "at_least" : h.goal_direction,
    // Only keep workout counting when the habit's unit can use workouts.
    workout_activities:
      workoutMeasure(h) && h.workout_activities?.length ? [...h.workout_activities] : null,
  };
}
