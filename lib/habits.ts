// Habit presets and display helpers (no database code here).

import {habitReminder} from "./habitReminders";
import { workoutMeasure } from "./workoutCredit";
import { addDays, toDateKey } from "./dates";
import type { GoalChange, Habit, HabitInput } from "./types";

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
    ...(h.reminders?{reminders:habitReminder(h.reminders)}:{}),
    ...(h.reminder_test?{reminder_test:h.reminder_test}:{}),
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

// ---------- goal history ----------
// Changing a goal only affects today and later: past days keep the goal they
// had, so raising 93 oz to 100 oz doesn't turn past 95 oz days into misses.

/** The habit with the goal that applied on `date` (target and direction). */
export function habitOn(habit: Habit, date: string): Habit {
  const past = (habit.goal_history ?? []).find((g) => date <= g.until);
  return past ? { ...habit, target: past.target, goal_direction: past.goal_direction } : habit;
}

/**
 * Goal history after saving `next` over `old` on `today`. The old goal is
 * kept for days through yesterday. Changing how the habit is tracked (daily ↔
 * weekly, check-off ↔ amount) starts over, since old goals no longer fit.
 */
export function nextGoalHistory(old: Habit, next: HabitInput, today: string): GoalChange[] {
  const history = old.goal_history ?? [];
  if (old.frequency !== next.frequency || old.tracking_type !== next.tracking_type) return [];
  if (old.target === next.target && old.goal_direction === next.goal_direction) return history;
  const yesterday = addDays(today, -1);
  // Created today: no past days to protect.
  if (toDateKey(new Date(old.created_at)) > yesterday) return history;
  // Already changed earlier today: yesterday's goal is already recorded.
  if (history.length && history[history.length - 1].until >= yesterday) return history;
  return [...history, { until: yesterday, target: old.target, goal_direction: old.goal_direction }];
}

/** Goal history read from the database (anything malformed is dropped). */
export function cleanGoalHistory(raw: unknown): GoalChange[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (g) =>
        g &&
        typeof g.until === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(g.until) &&
        Number.isFinite(Number(g.target)) &&
        (g.goal_direction === "at_least" || g.goal_direction === "at_most"),
    )
    .map((g) => ({ until: g.until, target: Number(g.target), goal_direction: g.goal_direction }))
    .sort((a, b) => a.until.localeCompare(b.until));
}
